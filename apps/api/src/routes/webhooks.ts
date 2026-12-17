import { Router } from 'express';
import { randomUUID as uuidv4 } from 'crypto';
import { env } from '../config/env';
import { UnauthorizedError } from '../lib/errors';
import { metrics } from '../lib/metrics';
import { verifyHmacSignature } from '../services/integrationAdapters';
import { store } from '../store/inMemoryStore';

export const webhooksRouter = Router();

webhooksRouter.post('/payment', (req, res, next) => {
  const signature = req.headers['x-webhook-signature'] as string | undefined;
  const rawBody = JSON.stringify(req.body);
  if (!verifyHmacSignature(rawBody, signature, env.paymentWebhookSecret)) {
    return next(new UnauthorizedError('Invalid payment webhook signature'));
  }

  const eventId = String(req.body.eventId || '');
  const eventType = String(req.body.eventType || '');
  if (!eventId || !eventType) {
    return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'Missing eventId or eventType' } });
  }

  const duplicate = store.webhookEvents.find((w) => w.provider === 'sandbox_pay' && w.eventId === eventId);
  if (duplicate) {
    metrics.webhookDeduplicatedTotal += 1;
    return res.status(200).json({ status: 'DUPLICATE_IGNORED', eventId });
  }

  store.webhookEvents.push({
    id: uuidv4(),
    provider: 'sandbox_pay',
    eventId,
    eventType,
    payload: req.body,
    processedAt: new Date(),
  });

  return res.status(200).json({ status: 'PROCESSED', eventId });
});

webhooksRouter.post('/shipping', (req, res, next) => {
  const signature = req.headers['x-webhook-signature'] as string | undefined;
  const rawBody = JSON.stringify(req.body);
  if (!verifyHmacSignature(rawBody, signature, env.shippingWebhookSecret)) {
    return next(new UnauthorizedError('Invalid shipping webhook signature'));
  }

  const eventId = String(req.body.eventId || '');
  const trackingNumber = String(req.body.trackingNumber || '');
  const newStatus = String(req.body.status || 'IN_TRANSIT');

  const duplicate = store.webhookEvents.find((w) => w.provider === 'sandbox_ship' && w.eventId === eventId);
  if (duplicate) {
    metrics.webhookDeduplicatedTotal += 1;
    return res.status(200).json({ status: 'DUPLICATE_IGNORED', eventId });
  }

  store.webhookEvents.push({
    id: uuidv4(),
    provider: 'sandbox_ship',
    eventId,
    eventType: 'SHIPMENT_UPDATE',
    payload: req.body,
    processedAt: new Date(),
  });

  const shipment = store.shipments.find((s) => s.trackingNumber === trackingNumber);
  if (shipment) {
    shipment.status = newStatus;
    if (newStatus === 'DELIVERED') {
      const order = store.orders.find((o) => o.id === shipment.orderId);
      if (order) order.status = 'DELIVERED';
    }
  }

  return res.status(200).json({ status: 'PROCESSED', eventId });
});
