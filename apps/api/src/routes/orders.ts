import { Router } from 'express';
import { randomUUID as uuidv4 } from 'crypto';
import { z } from 'zod';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../lib/errors';
import { AuthenticatedRequest, requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { paymentSandboxAdapter, shippingSandboxAdapter } from '../services/integrationAdapters';
import { store } from '../store/inMemoryStore';

export const ordersRouter = Router();

ordersRouter.get('/', requireAuth, (req: AuthenticatedRequest, res) => {
  const { role, userId } = req.user!;
  if (role === 'ADMIN' || role === 'WAREHOUSE_OPERATOR' || role === 'SUPPORT_AGENT') {
    return res.json({ data: store.orders });
  }
  if (role === 'SELLER') {
    const seller = store.sellers.find((s) => s.userId === userId);
    if (!seller) return res.json({ data: [] });
    const sellerOrders = store.orders
      .filter((o) => o.items.some((i) => i.sellerId === seller.id))
      .map((o) => ({
        ...o,
        items: o.items.filter((i) => i.sellerId === seller.id),
      }));
    return res.json({ data: sellerOrders });
  }
  // Customer sees only their own orders
  return res.json({ data: store.orders.filter((o) => o.customerId === userId) });
});

ordersRouter.get('/:id', requireAuth, (req: AuthenticatedRequest, res, next) => {
  const order = store.orders.find((o) => o.id === req.params.id);
  if (!order) return next(new NotFoundError('Order not found'));

  const { role, userId } = req.user!;
  if (role === 'CUSTOMER' && order.customerId !== userId) {
    return next(new ForbiddenError('Cannot access another customer order'));
  }
  if (role === 'SELLER') {
    const seller = store.sellers.find((s) => s.userId === userId);
    if (!seller || !order.items.some((i) => i.sellerId === seller.id)) {
      return next(new ForbiddenError('Cannot access order without your items'));
    }
  }
  const shipments = store.shipments.filter((s) => s.orderId === order.id);
  const returns = store.returns.filter((r) => r.orderId === order.id);
  return res.json({ ...order, shipments, returns });
});

// Partial or full fulfillment (Assessment 02 & 12)
ordersRouter.post('/:id/fulfill', requireAuth, requireRole('SELLER', 'WAREHOUSE_OPERATOR', 'ADMIN'), validateBody(z.object({
  items: z.array(z.object({
    orderItemId: z.string().min(1),
    quantity: z.number().int().positive(),
  })).min(1),
})), (req: AuthenticatedRequest, res, next) => {
  const order = store.orders.find((o) => o.id === req.params.id);
  if (!order) return next(new NotFoundError('Order not found'));
  if (!['PAID', 'RESERVED', 'PARTIALLY_FULFILLED'].includes(order.status)) {
    return next(new ConflictError(`Cannot fulfill order in status ${order.status}`));
  }

  for (const reqItem of req.body.items) {
    const line = order.items.find((i) => i.id === reqItem.orderItemId);
    if (!line) return next(new NotFoundError(`OrderItem ${reqItem.orderItemId} not found`));
    if (line.fulfilledQty + reqItem.quantity > line.quantity) {
      return next(new BadRequestError(`Fulfillment quantity exceeds ordered quantity for ${line.id}`));
    }
    line.fulfilledQty += reqItem.quantity;
  }

  const allFulfilled = order.items.every((i) => i.fulfilledQty === i.quantity);
  order.status = allFulfilled ? 'FULFILLED' : 'PARTIALLY_FULFILLED';
  order.updatedAt = new Date();
  return res.json(order);
});

ordersRouter.post('/:id/ship', requireAuth, requireRole('SELLER', 'WAREHOUSE_OPERATOR', 'ADMIN'), validateBody(z.object({
  carrier: z.string().min(2).max(40).default('UPS_SANDBOX'),
})), async (req, res, next) => {
  const order = store.orders.find((o) => o.id === req.params.id);
  if (!order) return next(new NotFoundError('Order not found'));
  if (!['PAID', 'PARTIALLY_FULFILLED', 'FULFILLED'].includes(order.status)) {
    return next(new ConflictError(`Cannot ship order in status ${order.status}`));
  }

  const label = await shippingSandboxAdapter.createShipmentLabel({
    orderId: order.id,
    carrier: req.body.carrier,
  });
  const shipment = {
    id: uuidv4(),
    orderId: order.id,
    carrier: label.carrier,
    trackingNumber: label.trackingNumber,
    status: label.status,
    providerShipmentId: label.providerShipmentId,
    createdAt: new Date(),
  };
  store.shipments.push(shipment);
  order.status = 'SHIPPED';
  order.updatedAt = new Date();
  return res.status(201).json(shipment);
});

// Return Request & Idempotent Refund (Assessment 02, 12, 15)
ordersRouter.post('/:id/returns', requireAuth, validateBody(z.object({
  reason: z.string().min(5).max(300),
  refundCents: z.number().int().positive(),
  idempotencyKey: z.string().min(4),
})), (req: AuthenticatedRequest, res, next) => {
  const order = store.orders.find((o) => o.id === req.params.id);
  if (!order) return next(new NotFoundError('Order not found'));
  if (req.user!.role === 'CUSTOMER' && order.customerId !== req.user!.userId) {
    return next(new ForbiddenError('Cannot request return for another customer order'));
  }
  if (req.body.refundCents > order.totalCents) {
    return next(new BadRequestError('Refund amount cannot exceed order total'));
  }

  const existing = store.returns.find((r) => r.idempotencyKey === req.body.idempotencyKey);
  if (existing) return res.status(200).json(existing);

  const ret = {
    id: uuidv4(),
    orderId: order.id,
    customerId: order.customerId,
    reason: req.body.reason,
    status: 'REQUESTED' as const,
    refundCents: req.body.refundCents,
    idempotencyKey: req.body.idempotencyKey,
    createdAt: new Date(),
  };
  store.returns.push(ret);
  return res.status(201).json(ret);
});

ordersRouter.post('/returns/:returnId/refund', requireAuth, requireRole('SUPPORT_AGENT', 'ADMIN'), async (req, res, next) => {
  const ret = store.returns.find((r) => r.id === req.params.returnId);
  if (!ret) return next(new NotFoundError('Return request not found'));

  // Idempotent guard: never issue duplicate refund!
  if (ret.status === 'REFUNDED') {
    return res.status(200).json({ returnRequest: ret, idempotentReplay: true });
  }

  const payment = store.payments.find((p) => p.orderId === ret.orderId && p.status === 'CAPTURED');
  if (!payment) {
    return next(new ConflictError('No captured payment found for refund'));
  }

  await paymentSandboxAdapter.refundPayment({
    providerPaymentId: payment.providerPaymentId,
    amountCents: ret.refundCents,
    idempotencyKey: `refund-${ret.id}`,
  });

  ret.status = 'REFUNDED';
  payment.status = 'REFUNDED';
  const order = store.orders.find((o) => o.id === ret.orderId);
  if (order) {
    order.status = 'REFUNDED';
    order.updatedAt = new Date();
  }

  return res.json({ returnRequest: ret, idempotentReplay: false });
});

ordersRouter.post('/products/:productId/reviews', requireAuth, validateBody(z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().min(3).max(1000),
})), (req: AuthenticatedRequest, res, next) => {
  const product = store.products.find((p) => p.id === req.params.productId);
  if (!product) return next(new NotFoundError('Product not found'));

  const existing = store.reviews.find((r) => r.productId === product.id && r.userId === req.user!.userId);
  if (existing) return next(new ConflictError('You have already reviewed this product'));

  const review = {
    id: uuidv4(),
    productId: product.id,
    userId: req.user!.userId,
    rating: req.body.rating,
    comment: req.body.comment,
    createdAt: new Date(),
  };
  store.reviews.push(review);
  return res.status(201).json(review);
});
