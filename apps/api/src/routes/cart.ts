import { Router } from 'express';
import { randomUUID as uuidv4 } from 'crypto';
import { z } from 'zod';
import { NotFoundError } from '../lib/errors';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { store } from '../store/inMemoryStore';

export const cartRouter = Router();

function getOrCreateCart(userId: string) {
  let cart = store.carts.find((c) => c.userId === userId);
  if (!cart) {
    cart = { id: uuidv4(), userId, items: [], updatedAt: new Date() };
    store.carts.push(cart);
  }
  return cart;
}

cartRouter.get('/', requireAuth, (req: AuthenticatedRequest, res) => {
  const cart = getOrCreateCart(req.user!.userId);
  const enriched = cart.items.map((item) => {
    const variant = store.variants.find((v) => v.id === item.variantId);
    const product = variant ? store.products.find((p) => p.id === variant.productId) : null;
    return {
      variantId: item.variantId,
      quantity: item.quantity,
      sku: variant?.sku,
      name: variant?.name,
      productTitle: product?.title,
      priceCents: variant?.priceCents || 0,
      lineTotalCents: (variant?.priceCents || 0) * item.quantity,
    };
  });
  const subtotalCents = enriched.reduce((s, i) => s + i.lineTotalCents, 0);
  return res.json({ id: cart.id, items: enriched, subtotalCents });
});

cartRouter.post('/items', requireAuth, validateBody(z.object({
  variantId: z.string().min(1),
  quantity: z.number().int().positive().max(100),
})), (req: AuthenticatedRequest, res, next) => {
  const variant = store.variants.find((v) => v.id === req.body.variantId && v.isActive);
  if (!variant) return next(new NotFoundError('Variant not found'));

  const cart = getOrCreateCart(req.user!.userId);
  const existing = cart.items.find((i) => i.variantId === req.body.variantId);
  if (existing) {
    existing.quantity += req.body.quantity;
  } else {
    cart.items.push({ variantId: req.body.variantId, quantity: req.body.quantity });
  }
  cart.updatedAt = new Date();
  return res.status(201).json(cart);
});

cartRouter.delete('/items/:variantId', requireAuth, (req: AuthenticatedRequest, res) => {
  const cart = getOrCreateCart(req.user!.userId);
  cart.items = cart.items.filter((i) => i.variantId !== req.params.variantId);
  cart.updatedAt = new Date();
  return res.json(cart);
});
