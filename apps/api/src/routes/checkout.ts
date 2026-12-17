import { Router } from 'express';
import { randomUUID as uuidv4 } from 'crypto';
import { z } from 'zod';
import { BadRequestError, ConflictError, NotFoundError } from '../lib/errors';
import { metrics } from '../lib/metrics';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { emailProviderAdapter, paymentSandboxAdapter } from '../services/integrationAdapters';
import { inventoryService } from '../services/inventoryService';
import { store } from '../store/inMemoryStore';
import { OrderItemRecord, StockReservationRecord } from '../store/types';

export const checkoutRouter = Router();

const checkoutSchema = z.object({
  idempotencyKey: z.string().min(6).max(128),
  discountCode: z.string().max(40).optional(),
  shippingAddress: z.object({
    line1: z.string().min(3),
    city: z.string().min(2),
    country: z.string().min(2),
    postalCode: z.string().min(2),
  }),
  items: z
    .array(
      z.object({
        variantId: z.string().min(1),
        quantity: z.number().int().positive().max(50),
      })
    )
    .optional(),
});

checkoutRouter.post('/', requireAuth, validateBody(checkoutSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const customerId = req.user!.userId;
    const { idempotencyKey, discountCode, shippingAddress } = req.body;

    // 1. Idempotency check (Assessment 07 & 15)
    const existingOrder = store.orders.find((o) => o.idempotencyKey === idempotencyKey);
    if (existingOrder) {
      return res.status(200).json({ order: existingOrder, idempotentReplay: true });
    }

    // Resolve items from body or user's cart
    let requestedItems = req.body.items as { variantId: string; quantity: number }[] | undefined;
    if (!requestedItems || requestedItems.length === 0) {
      const cart = store.carts.find((c) => c.userId === customerId);
      if (!cart || cart.items.length === 0) {
        return next(new BadRequestError('Cart is empty and no items were provided'));
      }
      requestedItems = cart.items;
    }

    const orderId = uuidv4();
    const reservedRecords: StockReservationRecord[] = [];
    const orderItems: OrderItemRecord[] = [];
    let subtotalCents = 0;

    // 2. Reserve stock atomically for each item; rollback on any conflict
    try {
      for (const item of requestedItems) {
        const variant = store.variants.find((v) => v.id === item.variantId && v.isActive);
        if (!variant) {
          throw new NotFoundError(`Variant ${item.variantId} not found`);
        }
        const product = store.products.find((p) => p.id === variant.productId);
        const seller = product ? store.sellers.find((s) => s.id === product.sellerId) : null;
        if (!product || !seller || seller.status !== 'APPROVED') {
          throw new BadRequestError(`Seller for variant ${variant.sku} is not active`);
        }

        const resv = await inventoryService.reserveStock({
          variantId: variant.id,
          quantity: item.quantity,
          idempotencyKey: `${idempotencyKey}-${variant.id}`,
          orderId,
        });
        reservedRecords.push(resv);

        const lineTotal = variant.priceCents * item.quantity;
        const commissionCents = Math.round(lineTotal * seller.commissionRate);
        subtotalCents += lineTotal;

        orderItems.push({
          id: uuidv4(),
          orderId,
          variantId: variant.id,
          sellerId: seller.id,
          quantity: item.quantity,
          fulfilledQty: 0,
          unitPriceCents: variant.priceCents,
          commissionCents,
          netSellerCents: lineTotal - commissionCents,
        });
      }
    } catch (err) {
      metrics.checkoutConflictTotal += 1;
      for (const r of reservedRecords) {
        await inventoryService.releaseReservation(r.id, `rollback-${idempotencyKey}-${r.id}`);
      }
      return next(err);
    }

    // 3. Discount validation & anti-abuse enforcement
    let discountCents = 0;
    if (discountCode) {
      const disc = store.discounts.find((d) => d.code.toUpperCase() === discountCode.toUpperCase() && d.isActive);
      if (!disc) {
        for (const r of reservedRecords) {
          await inventoryService.releaseReservation(r.id, `disc-fail-${idempotencyKey}-${r.id}`);
        }
        return next(new BadRequestError(`Invalid or inactive discount code: ${discountCode}`));
      }
      if (subtotalCents < disc.minOrderCents) {
        for (const r of reservedRecords) {
          await inventoryService.releaseReservation(r.id, `disc-min-${idempotencyKey}-${r.id}`);
        }
        return next(new BadRequestError(`Order subtotal must be at least ${disc.minOrderCents} cents for ${disc.code}`));
      }
      if (disc.maxUses !== null && disc.usedCount >= disc.maxUses) {
        for (const r of reservedRecords) {
          await inventoryService.releaseReservation(r.id, `disc-max-${idempotencyKey}-${r.id}`);
        }
        return next(new ConflictError('Discount usage limit reached'));
      }
      const userUses = store.orders.filter(
        (o) => o.customerId === customerId && o.discountCode?.toUpperCase() === disc.code.toUpperCase() && o.status !== 'CANCELLED'
      ).length;
      if (userUses >= disc.perUserLimit) {
        for (const r of reservedRecords) {
          await inventoryService.releaseReservation(r.id, `disc-user-${idempotencyKey}-${r.id}`);
        }
        return next(new ConflictError('Per-user discount limit exceeded'));
      }

      discountCents =
        disc.type === 'PERCENTAGE'
          ? Math.round((subtotalCents * disc.value) / 100)
          : Math.min(subtotalCents, disc.value);
      disc.usedCount += 1;
    }

    const shippingCents = subtotalCents >= 10000 ? 0 : 999;
    const totalCents = Math.max(100, subtotalCents - discountCents + shippingCents);

    // 4. Capture sandbox payment
    const payResult = await paymentSandboxAdapter.capturePayment({
      orderId,
      amountCents: totalCents,
      idempotencyKey: `pay-${idempotencyKey}`,
    });

    for (const r of reservedRecords) {
      await inventoryService.commitReservation(r.id, `commit-${idempotencyKey}-${r.id}`);
    }

    const order = {
      id: orderId,
      customerId,
      status: 'PAID' as const,
      subtotalCents,
      discountCents,
      shippingCents,
      totalCents,
      discountCode: discountCode?.toUpperCase(),
      idempotencyKey,
      shippingAddress,
      items: orderItems,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    store.orders.push(order);

    store.payments.push({
      id: uuidv4(),
      orderId,
      provider: payResult.provider,
      providerPaymentId: payResult.providerPaymentId,
      amountCents: totalCents,
      status: payResult.status,
      idempotencyKey: `pay-${idempotencyKey}`,
      createdAt: new Date(),
    });

    // Clear user's cart if present
    const cart = store.carts.find((c) => c.userId === customerId);
    if (cart) cart.items = [];

    metrics.checkoutSuccessTotal += 1;
    await emailProviderAdapter.sendEmail(
      req.user!.email,
      `Order Confirmed: ${order.id}`,
      `Thank you for your MarketSphere order totaling $${(totalCents / 100).toFixed(2)}.`
    );

    return res.status(201).json({ order, idempotentReplay: false });
  } catch (err) {
    return next(err);
  }
});
