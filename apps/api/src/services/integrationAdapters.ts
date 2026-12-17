import crypto from 'crypto';
import path from 'path';
import { randomUUID as uuidv4 } from 'crypto';
import { BadRequestError } from '../lib/errors';
import { logger } from '../lib/logger';

export function verifyHmacSignature(rawPayload: string, signature: string | undefined, secret: string): boolean {
  if (!signature) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawPayload).digest('hex');
  const provided = signature.startsWith('sha256=') ? signature.slice(7) : signature;
  if (provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(provided, 'hex'), Buffer.from(expected, 'hex'));
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3, baseDelayMs = 50): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, baseDelayMs * Math.pow(2, attempt - 1)));
      }
    }
  }
  throw lastError;
}

export const paymentSandboxAdapter = {
  async capturePayment(params: { orderId: string; amountCents: number; idempotencyKey: string }) {
    return withRetry(async () => {
      if (params.amountCents <= 0) {
        throw new BadRequestError('Payment amount must be positive');
      }
      const providerPaymentId = `pay_sbx_${crypto.createHash('sha256').update(params.idempotencyKey).digest('hex').slice(0, 16)}`;
      logger.info('Sandbox payment captured', { orderId: params.orderId, providerPaymentId });
      return {
        provider: 'sandbox_pay',
        providerPaymentId,
        status: 'CAPTURED' as const,
      };
    });
  },

  async refundPayment(params: { providerPaymentId: string; amountCents: number; idempotencyKey: string }) {
    return withRetry(async () => {
      const refundId = `ref_sbx_${crypto.createHash('sha256').update(params.idempotencyKey).digest('hex').slice(0, 16)}`;
      logger.info('Sandbox refund processed', { providerPaymentId: params.providerPaymentId, refundId });
      return { refundId, status: 'REFUNDED' as const };
    });
  },
};

export const shippingSandboxAdapter = {
  async createShipmentLabel(params: { orderId: string; carrier: string }) {
    return withRetry(async () => {
      const trackingNumber = `TRK-${uuidv4().slice(0, 8).toUpperCase()}`;
      return {
        providerShipmentId: `shp_sbx_${uuidv4().slice(0, 12)}`,
        carrier: params.carrier,
        trackingNumber,
        status: 'LABEL_CREATED',
      };
    });
  },
};

export const emailProviderAdapter = {
  sentEmails: [] as { to: string; subject: string; body: string; sentAt: Date }[],
  async sendEmail(to: string, subject: string, body: string) {
    this.sentEmails.push({ to, subject, body, sentAt: new Date() });
    logger.info('Mock email dispatched', { to, subject });
    return { messageId: `msg_${uuidv4().slice(0, 12)}`, status: 'SENT' };
  },
};

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/csv']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export const objectStorageAdapter = {
  validateAndStoreUpload(params: { filename: string; mimeType: string; sizeBytes: number }) {
    if (!ALLOWED_MIME_TYPES.has(params.mimeType)) {
      throw new BadRequestError(`Unsupported file type: ${params.mimeType}`);
    }
    if (params.sizeBytes <= 0 || params.sizeBytes > MAX_UPLOAD_BYTES) {
      throw new BadRequestError(`File size must be between 1 byte and ${MAX_UPLOAD_BYTES} bytes`);
    }
    const base = path.basename(params.filename).replace(/[^a-zA-Z0-9._-]/g, '_');
    const objectKey = `uploads/${uuidv4()}-${base}`;
    return {
      objectKey,
      url: `/storage/${objectKey}`,
      mimeType: params.mimeType,
      sizeBytes: params.sizeBytes,
    };
  },
};
