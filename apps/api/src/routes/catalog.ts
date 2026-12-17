import { Router } from 'express';
import { randomUUID as uuidv4 } from 'crypto';
import { z } from 'zod';
import { env } from '../config/env';
import { ForbiddenError, NotFoundError } from '../lib/errors';
import { AuthenticatedRequest, requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { inventoryService } from '../services/inventoryService';
import { store } from '../store/inMemoryStore';

export const catalogRouter = Router();

const createProductSchema = z.object({
  title: z.string().min(3).max(160),
  description: z.string().min(10).max(2000),
  category: z.string().min(2).max(80),
  variants: z
    .array(
      z.object({
        sku: z.string().min(3).max(64),
        name: z.string().min(1).max(80),
        priceCents: z.number().int().positive(),
        initialStock: z.number().int().nonnegative().default(0),
      })
    )
    .min(1),
});

catalogRouter.get('/products', (req, res) => {
  const q = String(req.query.q || '').toLowerCase();
  const category = String(req.query.category || '');
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));

  let items = store.products.filter((p) => p.isActive);
  if (q) {
    items = items.filter(
      (p) => p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)
    );
  }
  if (category) {
    items = items.filter((p) => p.category.toLowerCase() === category.toLowerCase());
  }

  const total = items.length;
  const paged = items.slice((page - 1) * limit, page * limit).map((p) => {
    const variants = store.variants
      .filter((v) => v.productId === p.id && v.isActive)
      .map((v) => {
        const inv = store.inventories.filter((i) => i.variantId === v.id);
        const availableStock = inv.reduce((sum, i) => sum + (i.onHand - i.reserved), 0);
        return { ...v, availableStock };
      });
    const seller = store.sellers.find((s) => s.id === p.sellerId);
    return {
      ...p,
      sellerName: seller?.businessName || 'Unknown Seller',
      variants,
    };
  });

  return res.json({
    data: paged,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
});

catalogRouter.get('/products/:id', (req, res, next) => {
  const product = store.products.find((p) => p.id === req.params.id || p.slug === req.params.id);
  if (!product) return next(new NotFoundError('Product not found'));

  const variants = store.variants
    .filter((v) => v.productId === product.id && v.isActive)
    .map((v) => {
      const inv = store.inventories.filter((i) => i.variantId === v.id);
      const availableStock = inv.reduce((sum, i) => sum + (i.onHand - i.reserved), 0);
      return { ...v, availableStock };
    });
  const reviews = store.reviews.filter((r) => r.productId === product.id);
  const seller = store.sellers.find((s) => s.id === product.sellerId);

  return res.json({
    ...product,
    sellerName: seller?.businessName || 'Unknown Seller',
    variants,
    reviews,
  });
});

catalogRouter.post('/products', requireAuth, requireRole('SELLER', 'ADMIN'), validateBody(createProductSchema), (req: AuthenticatedRequest, res, next) => {
  const seller = store.sellers.find((s) => s.userId === req.user!.userId);
  if (!seller && req.user!.role !== 'ADMIN') {
    return next(new ForbiddenError('Seller profile required'));
  }
  const effectiveSeller = seller || store.sellers[0];
  if (effectiveSeller.status !== 'APPROVED') {
    return next(new ForbiddenError('Seller account must be APPROVED to publish products'));
  }

  const productId = uuidv4();
  const slug = `${req.body.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${productId.slice(0, 6)}`;
  const product = {
    id: productId,
    sellerId: effectiveSeller.id,
    title: req.body.title,
    slug,
    description: req.body.description,
    category: req.body.category,
    isActive: true,
    createdAt: new Date(),
  };
  store.products.push(product);

  let warehouse = store.warehouses.find((w) => w.sellerId === effectiveSeller.id);
  if (!warehouse) {
    warehouse = {
      id: uuidv4(),
      sellerId: effectiveSeller.id,
      name: `${effectiveSeller.businessName} Default Warehouse`,
      code: `WH-${effectiveSeller.slug.toUpperCase().slice(0, 8)}`,
      region: 'us-east',
    };
    store.warehouses.push(warehouse);
  }

  const createdVariants = [];
  for (const v of req.body.variants) {
    const variant = {
      id: uuidv4(),
      productId,
      sku: v.sku,
      name: v.name,
      attributes: {},
      priceCents: v.priceCents,
      currency: 'USD',
      isActive: true,
    };
    store.variants.push(variant);
    const invId = uuidv4();
    store.inventories.push({
      id: invId,
      variantId: variant.id,
      warehouseId: warehouse.id,
      onHand: v.initialStock,
      reserved: 0,
      version: 1,
    });
    createdVariants.push({ ...variant, availableStock: v.initialStock });
  }

  return res.status(201).json({ ...product, variants: createdVariants });
});

catalogRouter.patch('/products/:id', requireAuth, requireRole('SELLER', 'ADMIN'), validateBody(z.object({
  title: z.string().min(3).max(160).optional(),
  description: z.string().min(10).max(2000).optional(),
  isActive: z.boolean().optional(),
})), (req: AuthenticatedRequest, res, next) => {
  const product = store.products.find((p) => p.id === req.params.id);
  if (!product) return next(new NotFoundError('Product not found'));

  if (req.user!.role !== 'ADMIN') {
    const seller = store.sellers.find((s) => s.userId === req.user!.userId);
    if (!seller || product.sellerId !== seller.id) {
      return next(new ForbiddenError('You do not own this product'));
    }
  }

  if (req.body.title !== undefined) product.title = req.body.title;
  if (req.body.description !== undefined) product.description = req.body.description;
  if (req.body.isActive !== undefined) product.isActive = req.body.isActive;

  return res.json(product);
});

catalogRouter.post('/inventory/restock', requireAuth, requireRole('SELLER', 'WAREHOUSE_OPERATOR', 'ADMIN'), validateBody(z.object({
  variantId: z.string().min(1),
  quantity: z.number().int().positive(),
  idempotencyKey: z.string().min(4),
  note: z.string().optional(),
})), async (req: AuthenticatedRequest, res, next) => {
  try {
    const inv = store.inventories.find((i) => i.variantId === req.body.variantId);
    if (!inv) return next(new NotFoundError('Inventory record not found'));

    if (req.user!.role === 'SELLER') {
      const seller = store.sellers.find((s) => s.userId === req.user!.userId);
      const variant = store.variants.find((v) => v.id === req.body.variantId);
      const product = variant ? store.products.find((p) => p.id === variant.productId) : null;
      if (!seller || !product || product.sellerId !== seller.id) {
        return next(new ForbiddenError('Cannot restock another seller product'));
      }
    }

    const updated = await inventoryService.restock(inv.id, req.body.quantity, req.body.idempotencyKey, req.body.note);
    return res.json(updated);
  } catch (err) {
    return next(err);
  }
});

catalogRouter.get('/recommendations/:userId', async (req, res) => {
  try {
    const targetUrl = new URL(`/api/v1/recommendations/${encodeURIComponent(String(req.params.userId))}`, env.pythonEngineUrl);
    const upstream = await fetch(targetUrl, { signal: AbortSignal.timeout(3000) });
    if (upstream.ok) {
      const data = await upstream.json();
      return res.json(data);
    }
  } catch {
    // Graceful fallback if python-engine is unreachable
  }
  const fallback = store.products.filter((p) => p.isActive).slice(0, 3).map((p) => ({
    product_id: p.id,
    title: p.title,
    category: p.category,
    score: 0.75,
    reason: 'Marketplace fallback recommendation',
    is_fallback: true,
  }));
  return res.json({ user_id: req.params.userId, strategy: 'API_FALLBACK', confidence: 0.6, recommendations: fallback });
});
