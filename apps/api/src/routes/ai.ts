import { Router } from 'express';
import { randomUUID as uuidv4 } from 'crypto';
import { z } from 'zod';
import { AuthenticatedRequest, optionalAuth, requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { aiGatewayService, MCP_TOOL_REGISTRY } from '../services/aiGatewayService';
import { store } from '../store/inMemoryStore';

export const aiRouter = Router();

aiRouter.post('/chat', optionalAuth, validateBody(z.object({
  message: z.string().min(1).max(1000),
})), async (req: AuthenticatedRequest, res, next) => {
  try {
    const correlationId = req.requestId || uuidv4();
    const userRole = req.user?.role || 'CUSTOMER';
    const seller = req.user ? store.sellers.find((s) => s.userId === req.user!.userId) : undefined;

    const result = await aiGatewayService.chat({
      message: req.body.message,
      userId: req.user?.userId,
      userRole,
      tenantId: seller?.id,
      correlationId,
    });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

aiRouter.post('/chat/stream', optionalAuth, validateBody(z.object({
  message: z.string().min(1).max(1000),
})), async (req: AuthenticatedRequest, res, next) => {
  try {
    const correlationId = req.requestId || uuidv4();
    const userRole = req.user?.role || 'CUSTOMER';
    const seller = req.user ? store.sellers.find((s) => s.userId === req.user!.userId) : undefined;

    const result = await aiGatewayService.chat({
      message: req.body.message,
      userId: req.user?.userId,
      userRole,
      tenantId: seller?.id,
      correlationId,
    });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const words = result.answer.split(' ');
    for (let i = 0; i < words.length; i += 4) {
      const chunk = words.slice(i, i + 4).join(' ') + ' ';
      res.write(`data: ${JSON.stringify({ type: 'token', content: chunk })}\n\n`);
    }
    res.write(`data: ${JSON.stringify({ type: 'done', ...result })}\n\n`);
    res.end();
  } catch (err) {
    return next(err);
  }
});

aiRouter.get('/tools', requireAuth, (_req, res) => {
  return res.json({ tools: MCP_TOOL_REGISTRY });
});

aiRouter.post('/tools/propose', requireAuth, validateBody(z.object({
  toolName: z.string().min(1),
  proposedArgs: z.record(z.unknown()),
  idempotencyKey: z.string().min(4),
})), (req: AuthenticatedRequest, res, next) => {
  try {
    const approval = aiGatewayService.proposeToolAction({
      toolName: req.body.toolName,
      proposedArgs: req.body.proposedArgs,
      requestedById: req.user!.userId,
      userRole: req.user!.role,
      correlationId: req.requestId || uuidv4(),
      idempotencyKey: req.body.idempotencyKey,
    });
    return res.status(201).json(approval);
  } catch (err) {
    return next(err);
  }
});

aiRouter.post('/approvals/:id/decide', requireAuth, requireRole('ADMIN', 'SUPPORT_AGENT'), validateBody(z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
})), (req: AuthenticatedRequest, res, next) => {
  try {
    const updated = aiGatewayService.decideApproval({
      approvalId: String(req.params.id),
      decision: req.body.decision,
      approverId: req.user!.userId,
    });
    return res.json(updated);
  } catch (err) {
    return next(err);
  }
});

aiRouter.post('/feedback', optionalAuth, validateBody(z.object({
  correlationId: z.string().min(1),
  helpful: z.boolean(),
  correction: z.string().max(500).optional(),
})), (req: AuthenticatedRequest, res) => {
  store.auditLogs.push({
    id: uuidv4(),
    actorId: req.user?.userId,
    actorRole: req.user?.role,
    action: 'AI_FEEDBACK',
    entityType: 'AiRequestLog',
    entityId: req.body.correlationId,
    requestId: req.requestId,
    metadata: { helpful: req.body.helpful, correction: req.body.correction },
    createdAt: new Date(),
  });
  return res.status(201).json({ status: 'RECORDED' });
});
