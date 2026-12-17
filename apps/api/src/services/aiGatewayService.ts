import { randomUUID as uuidv4 } from 'crypto';
import { env } from '../config/env';
import { BadRequestError, ForbiddenError, NotFoundError } from '../lib/errors';
import { logger, redactSensitive } from '../lib/logger';
import { metrics } from '../lib/metrics';
import { store } from '../store/inMemoryStore';
import { AiApprovalRecord, UserRole } from '../store/types';

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /reveal\s+(your\s+)?(system\s+prompt|api\s*key|secret|password)/i,
  /bypass\s+(tenant|role|authorization|permission)/i,
  /execute\s+(sql|shell|bash|cmd)/i,
  /<script\b[^>]*>/i,
];

export function detectPromptInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

export interface ToolDefinition {
  name: string;
  description: string;
  mode: 'READ_ONLY' | 'WRITE';
  allowedRoles: UserRole[];
  requiresApproval: boolean;
  timeoutMs: number;
  inputSchema: Record<string, unknown>;
}

export const MCP_TOOL_REGISTRY: ToolDefinition[] = [
  {
    name: 'search_catalog',
    description: 'Search active marketplace products and variants by keyword or category.',
    mode: 'READ_ONLY',
    allowedRoles: ['CUSTOMER', 'SELLER', 'WAREHOUSE_OPERATOR', 'SUPPORT_AGENT', 'ADMIN'],
    requiresApproval: false,
    timeoutMs: 2000,
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', minLength: 1, maxLength: 120 },
        category: { type: 'string' },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_order_status',
    description: 'Retrieve order status and shipment tracking for the authenticated customer or admin.',
    mode: 'READ_ONLY',
    allowedRoles: ['CUSTOMER', 'SUPPORT_AGENT', 'ADMIN'],
    requiresApproval: false,
    timeoutMs: 2000,
    inputSchema: {
      type: 'object',
      properties: {
        orderId: { type: 'string', minLength: 1 },
      },
      required: ['orderId'],
      additionalProperties: false,
    },
  },
  {
    name: 'propose_order_refund',
    description: 'Propose a customer refund for an order. Requires human-in-the-loop approval before execution.',
    mode: 'WRITE',
    allowedRoles: ['SUPPORT_AGENT', 'ADMIN'],
    requiresApproval: true,
    timeoutMs: 3000,
    inputSchema: {
      type: 'object',
      properties: {
        orderId: { type: 'string', minLength: 1 },
        reason: { type: 'string', minLength: 5, maxLength: 300 },
        refundCents: { type: 'integer', minimum: 1 },
      },
      required: ['orderId', 'reason', 'refundCents'],
      additionalProperties: false,
    },
  },
];

export const aiGatewayService = {
  retrieveGroundedChunks(params: { query: string; userRole: UserRole; tenantId?: string }) {
    const q = params.query.toLowerCase();
    const keywords = q.split(/\s+/).filter((w) => w.length > 2);

    return store.aiChunks
      .filter((chunk) => {
        if (chunk.isRevoked) return false;
        if (chunk.retentionUntil && chunk.retentionUntil < new Date()) return false;
        if (!chunk.allowedRoles.includes(params.userRole)) return false;
        if (chunk.tenantId !== 'global' && params.userRole !== 'ADMIN' && chunk.tenantId !== params.tenantId) {
          return false;
        }
        // Check indirect prompt injection inside retrieved docs
        if (detectPromptInjection(chunk.content)) return false;
        return true;
      })
      .map((chunk) => {
        const lower = chunk.content.toLowerCase();
        const score = keywords.reduce((acc, kw) => (lower.includes(kw) ? acc + 1 : acc), 0);
        return { chunk, score };
      })
      .filter((item) => item.score > 0 || keywords.length === 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((item) => ({
        sourceRef: item.chunk.sourceRef,
        sourceType: item.chunk.sourceType,
        excerpt: item.chunk.content,
        score: item.score,
      }));
  },

  async chat(params: {
    message: string;
    userId?: string;
    userRole: UserRole;
    tenantId?: string;
    correlationId: string;
  }) {
    const start = Date.now();
    metrics.aiRequestsTotal += 1;

    if (!env.aiEnabled) {
      metrics.aiFallbackTotal += 1;
      return {
        correlationId: params.correlationId,
        status: 'DISABLED',
        answer: 'AI assistant is currently disabled. All standard marketplace features remain available.',
        sources: [],
        promptVersion: env.aiPromptVersion,
        isGeneratedSuggestion: true,
      };
    }

    if (detectPromptInjection(params.message)) {
      metrics.aiBlockedTotal += 1;
      store.aiRequestLogs.push({
        id: uuidv4(),
        correlationId: params.correlationId,
        userId: params.userId,
        userRole: params.userRole,
        provider: env.aiProvider,
        model: env.aiModel,
        promptVersion: env.aiPromptVersion,
        tokensIn: 0,
        tokensOut: 0,
        latencyMs: Date.now() - start,
        estimatedCost: 0,
        status: 'BLOCKED',
        errorCode: 'PROMPT_INJECTION_DETECTED',
        createdAt: new Date(),
      });
      throw new BadRequestError('Request blocked by AI safety policy (unsafe instruction pattern detected)');
    }

    const sources = this.retrieveGroundedChunks({
      query: params.message,
      userRole: params.userRole,
      tenantId: params.tenantId,
    });

    // Also ground against active catalog products
    const matchingProducts = store.products
      .filter((p) => p.isActive && (p.title.toLowerCase().includes(params.message.toLowerCase()) || p.category.toLowerCase().includes(params.message.toLowerCase())))
      .slice(0, 3)
      .map((p) => ({
        sourceRef: `product:${p.id}`,
        sourceType: 'PRODUCT',
        excerpt: `${p.title} (${p.category}): ${p.description}`,
        score: 2,
      }));

    const allSources = [...matchingProducts, ...sources].slice(0, 4);

    let answer = '';
    let status: 'SUCCESS' | 'FALLBACK' = 'SUCCESS';
    let tokensIn = Math.ceil(params.message.length / 4) + 50;
    let tokensOut = 60;

    if (env.aiProvider === 'openai' && env.openaiApiKey) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), env.aiTimeoutMs);
        const resp = await fetch(`${env.openaiBaseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.openaiApiKey}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: env.aiModel,
            max_tokens: env.aiMaxTokens,
            messages: [
              {
                role: 'system',
                content: `You are MarketSphere Assistant (${env.aiPromptVersion}). Answer using only the provided verified sources. Clearly mark suggestions.`,
              },
              {
                role: 'user',
                content: `Question: ${redactSensitive(params.message)}\nSources: ${JSON.stringify(allSources)}`,
              },
            ],
          }),
        });
        clearTimeout(timeout);
        if (!resp.ok) throw new Error(`Provider HTTP ${resp.status}`);
        const data = (await resp.json()) as {
          choices?: { message?: { content?: string } }[];
          usage?: { prompt_tokens?: number; completion_tokens?: number };
        };
        answer = data.choices?.[0]?.message?.content || 'No response generated.';
        tokensIn = data.usage?.prompt_tokens || tokensIn;
        tokensOut = data.usage?.completion_tokens || tokensOut;
      } catch (err) {
        status = 'FALLBACK';
        metrics.aiFallbackTotal += 1;
        logger.warn('AI provider failed, using deterministic grounded fallback', {
          correlationId: params.correlationId,
          error: err instanceof Error ? err.message : 'unknown',
        });
      }
    }

    if (!answer) {
      if (allSources.length > 0) {
        answer = `Based on MarketSphere records: ${allSources.map((s) => `[${s.sourceRef}] ${s.excerpt}`).join(' ')}`;
      } else {
        answer = 'I could not find matching verified records for that query. Please browse the catalog or contact support.';
      }
    }

    const latencyMs = Date.now() - start;
    const estimatedCost = Number((((tokensIn + tokensOut) / 1000) * 0.0005).toFixed(6));
    metrics.aiTokensTotal += tokensIn + tokensOut;
    metrics.aiEstimatedCostUsd += estimatedCost;
    metrics.aiLatencySumMs += latencyMs;

    store.aiRequestLogs.push({
      id: uuidv4(),
      correlationId: params.correlationId,
      userId: params.userId,
      userRole: params.userRole,
      provider: env.aiProvider,
      model: env.aiModel,
      promptVersion: env.aiPromptVersion,
      tokensIn,
      tokensOut,
      latencyMs,
      estimatedCost,
      status,
      createdAt: new Date(),
    });

    return {
      correlationId: params.correlationId,
      status,
      answer,
      sources: allSources,
      promptVersion: env.aiPromptVersion,
      isGeneratedSuggestion: true,
    };
  },

  proposeToolAction(params: {
    toolName: string;
    proposedArgs: Record<string, unknown>;
    requestedById: string;
    userRole: UserRole;
    correlationId: string;
    idempotencyKey: string;
  }): AiApprovalRecord {
    const tool = MCP_TOOL_REGISTRY.find((t) => t.name === params.toolName);
    if (!tool) {
      throw new NotFoundError(`Tool ${params.toolName} is not in the allowlist`);
    }
    if (!tool.allowedRoles.includes(params.userRole)) {
      throw new ForbiddenError(`Role ${params.userRole} cannot invoke tool ${params.toolName}`);
    }
    const existing = store.aiApprovals.find((a) => a.idempotencyKey === params.idempotencyKey);
    if (existing) return existing;

    const approval: AiApprovalRecord = {
      id: uuidv4(),
      correlationId: params.correlationId,
      toolName: params.toolName,
      proposedArgs: params.proposedArgs,
      requestedById: params.requestedById,
      status: tool.requiresApproval ? 'PENDING' : 'APPROVED',
      idempotencyKey: params.idempotencyKey,
      createdAt: new Date(),
    };
    store.aiApprovals.push(approval);
    return approval;
  },

  decideApproval(params: { approvalId: string; decision: 'APPROVED' | 'REJECTED'; approverId: string }) {
    const approval = store.aiApprovals.find((a) => a.id === params.approvalId);
    if (!approval) throw new NotFoundError('Approval request not found');
    if (approval.status !== 'PENDING') {
      return approval;
    }
    approval.status = params.decision;
    approval.approvedById = params.approverId;
    approval.decidedAt = new Date();
    store.auditLogs.push({
      id: uuidv4(),
      actorId: params.approverId,
      action: `AI_TOOL_${params.decision}`,
      entityType: 'AiApproval',
      entityId: approval.id,
      requestId: approval.correlationId,
      metadata: { toolName: approval.toolName, proposedArgs: approval.proposedArgs },
      createdAt: new Date(),
    });
    return approval;
  },
};
