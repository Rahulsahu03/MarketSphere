import { Router } from 'express';
import { randomUUID as uuidv4 } from 'crypto';
import { z } from 'zod';
import { ConflictError, ForbiddenError, NotFoundError } from '../lib/errors';
import { AuthenticatedRequest, requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { store } from '../store/inMemoryStore';

export const sellersRouter = Router();

sellersRouter.post('/onboard', requireAuth, requireRole('SELLER', 'CUSTOMER'), validateBody(z.object({
  businessName: z.string().min(3).max(120),
  payoutAccount: z.string().min(4).max(120),
})), (req: AuthenticatedRequest, res, next) => {
  const existing = store.sellers.find((s) => s.userId === req.user!.userId);
  if (existing) {
    return next(new ConflictError('Seller profile already exists for this user'));
  }

  const slug = `${req.body.businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${uuidv4().slice(0, 4)}`;
  const seller = {
    id: uuidv4(),
    userId: req.user!.userId,
    businessName: req.body.businessName,
    slug,
    commissionRate: 0.10,
    status: 'PENDING' as const,
    payoutAccount: req.body.payoutAccount,
    createdAt: new Date(),
  };
  store.sellers.push(seller);

  const user = store.users.find((u) => u.id === req.user!.userId);
  if (user && user.role === 'CUSTOMER') {
    user.role = 'SELLER';
  }

  return res.status(201).json(seller);
});

sellersRouter.get('/', requireAuth, requireRole('ADMIN'), (_req, res) => {
  return res.json({ data: store.sellers });
});

sellersRouter.patch('/:id/status', requireAuth, requireRole('ADMIN'), validateBody(z.object({
  status: z.enum(['PENDING', 'APPROVED', 'SUSPENDED']),
})), (req: AuthenticatedRequest, res, next) => {
  const seller = store.sellers.find((s) => s.id === req.params.id);
  if (!seller) return next(new NotFoundError('Seller not found'));
  seller.status = req.body.status;
  store.auditLogs.push({
    id: uuidv4(),
    actorId: req.user!.userId,
    actorRole: req.user!.role,
    action: 'SELLER_STATUS_UPDATED',
    entityType: 'Seller',
    entityId: seller.id,
    requestId: req.requestId,
    metadata: { status: seller.status },
    createdAt: new Date(),
  });
  return res.json(seller);
});

sellersRouter.get('/:id/settlements', requireAuth, requireRole('SELLER', 'ADMIN'), (req: AuthenticatedRequest, res, next) => {
  const seller = store.sellers.find((s) => s.id === req.params.id);
  if (!seller) return next(new NotFoundError('Seller not found'));

  if (req.user!.role !== 'ADMIN' && seller.userId !== req.user!.userId) {
    return next(new ForbiddenError('Cannot view settlements for another seller'));
  }

  const settlements = store.settlements.filter((st) => st.sellerId === seller.id);
  return res.json({ data: settlements });
});

sellersRouter.post('/:id/settlements/generate', requireAuth, requireRole('ADMIN'), (req, res, next) => {
  const seller = store.sellers.find((s) => s.id === req.params.id);
  if (!seller) return next(new NotFoundError('Seller not found'));

  const paidOrders = store.orders.filter((o) => ['PAID', 'FULFILLED', 'SHIPPED', 'DELIVERED'].includes(o.status));
  let grossCents = 0;
  let feeCents = 0;
  let netCents = 0;

  for (const order of paidOrders) {
    for (const item of order.items) {
      if (item.sellerId === seller.id) {
        grossCents += item.unitPriceCents * item.quantity;
        feeCents += item.commissionCents;
        netCents += item.netSellerCents;
      }
    }
  }

  const settlement = {
    id: uuidv4(),
    sellerId: seller.id,
    periodStart: new Date(Date.now() - 7 * 24 * 3600_000),
    periodEnd: new Date(),
    grossCents,
    feeCents,
    netCents,
    status: 'PAID' as const,
    createdAt: new Date(),
  };
  store.settlements.push(settlement);
  return res.status(201).json(settlement);
});
