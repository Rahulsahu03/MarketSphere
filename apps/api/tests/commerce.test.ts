import crypto from 'crypto';
import request from 'supertest';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { inventoryService } from '../src/services/inventoryService';
import { store } from '../src/store/inMemoryStore';

const app = createApp();

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return res.body.accessToken;
}

describe('MarketSphere Commerce API & Concurrency Suite (Assessments 02, 04, 07, 08, 12, 15)', () => {
  beforeEach(() => {
    store.reset();
  });

  it('prevents overselling when two customers checkout the last item simultaneously', async () => {
    const aliceToken = await loginAs('customer@marketsphere.local', 'CustomerPass123!');
    const bobToken = await loginAs('customer2@marketsphere.local', 'CustomerPass123!');

    const address = { line1: '123 Main St', city: 'Austin', country: 'US', postalCode: '78701' };

    // var-keyc-red has exactly 1 unit in stock
    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/v1/checkout')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({
          idempotencyKey: 'concurrent-alice-001',
          shippingAddress: address,
          items: [{ variantId: 'var-keyc-red', quantity: 1 }],
        }),
      request(app)
        .post('/api/v1/checkout')
        .set('Authorization', `Bearer ${bobToken}`)
        .send({
          idempotencyKey: 'concurrent-bob-001',
          shippingAddress: address,
          items: [{ variantId: 'var-keyc-red', quantity: 1 }],
        }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const inv = store.inventories.find((i) => i.variantId === 'var-keyc-red')!;
    expect(inv.onHand).toBe(0);
    expect(inv.reserved).toBe(0);
  });

  it('enforces idempotent checkout and prevents duplicate orders', async () => {
    const token = await loginAs('customer@marketsphere.local', 'CustomerPass123!');
    const payload = {
      idempotencyKey: 'idem-order-12345',
      shippingAddress: { line1: '10 Oak Ave', city: 'Boston', country: 'US', postalCode: '02101' },
      items: [{ variantId: 'var-aero-blk', quantity: 1 }],
    };

    const first = await request(app).post('/api/v1/checkout').set('Authorization', `Bearer ${token}`).send(payload);
    expect(first.status).toBe(201);
    expect(first.body.idempotentReplay).toBe(false);

    const second = await request(app).post('/api/v1/checkout').set('Authorization', `Bearer ${token}`).send(payload);
    expect(second.status).toBe(200);
    expect(second.body.idempotentReplay).toBe(true);
    expect(second.body.order.id).toBe(first.body.order.id);
    expect(store.orders.length).toBe(1);
  });

  it('prevents discount abuse beyond per-user limit', async () => {
    const token = await loginAs('customer@marketsphere.local', 'CustomerPass123!');
    const address = { line1: '10 Oak Ave', city: 'Boston', country: 'US', postalCode: '02101' };

    const first = await request(app)
      .post('/api/v1/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({
        idempotencyKey: 'disc-use-1',
        discountCode: 'WELCOME10',
        shippingAddress: address,
        items: [{ variantId: 'var-aero-blk', quantity: 1 }],
      });
    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/v1/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({
        idempotencyKey: 'disc-use-2',
        discountCode: 'WELCOME10',
        shippingAddress: address,
        items: [{ variantId: 'var-aero-blk', quantity: 1 }],
      });
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('CONFLICT');
  });

  it('expires stale reservations and releases stock back to available pool', async () => {
    const resv = await inventoryService.reserveStock({
      variantId: 'var-aero-blk',
      quantity: 3,
      idempotencyKey: 'stale-resv-1',
      ttlMinutes: -5, // already expired
    });
    expect(resv.status).toBe('ACTIVE');

    const released = await inventoryService.expireStaleReservations(new Date());
    expect(released).toBe(1);

    const inv = store.inventories.find((i) => i.variantId === 'var-aero-blk')!;
    expect(inv.reserved).toBe(0);
    expect(inv.onHand).toBe(25);
  });

  it('supports partial fulfillment, shipping, returns, and idempotent refunds', async () => {
    const customerToken = await loginAs('customer@marketsphere.local', 'CustomerPass123!');
    const adminToken = await loginAs('admin@marketsphere.local', 'AdminPass123!');

    const checkoutRes = await request(app)
      .post('/api/v1/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        idempotencyKey: 'fulfill-flow-1',
        shippingAddress: { line1: '50 Pine St', city: 'Seattle', country: 'US', postalCode: '98101' },
        items: [{ variantId: 'var-aero-blk', quantity: 2 }],
      });
    expect(checkoutRes.status).toBe(201);
    const order = checkoutRes.body.order;
    const itemId = order.items[0].id;

    // Partial fulfill (1 of 2)
    const partialRes = await request(app)
      .post(`/api/v1/orders/${order.id}/fulfill`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ items: [{ orderItemId: itemId, quantity: 1 }] });
    expect(partialRes.status).toBe(200);
    expect(partialRes.body.status).toBe('PARTIALLY_FULFILLED');

    // Request return & process refund twice (idempotent)
    const retRes = await request(app)
      .post(`/api/v1/orders/${order.id}/returns`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'Changed my mind', refundCents: 19900, idempotencyKey: 'ret-key-1' });
    expect(retRes.status).toBe(201);

    const ref1 = await request(app)
      .post(`/api/v1/orders/returns/${retRes.body.id}/refund`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(ref1.status).toBe(200);
    expect(ref1.body.idempotentReplay).toBe(false);

    const ref2 = await request(app)
      .post(`/api/v1/orders/returns/${retRes.body.id}/refund`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(ref2.status).toBe(200);
    expect(ref2.body.idempotentReplay).toBe(true);
  });

  it('verifies HMAC webhook signatures and deduplicates duplicate webhook events', async () => {
    const payload = { eventId: 'evt_pay_001', eventType: 'payment.captured', orderId: 'ord-1' };
    const sig = crypto.createHmac('sha256', env.paymentWebhookSecret).update(JSON.stringify(payload)).digest('hex');

    const badSig = await request(app)
      .post('/api/v1/webhooks/payment')
      .set('x-webhook-signature', 'invalid')
      .send(payload);
    expect(badSig.status).toBe(401);

    const first = await request(app)
      .post('/api/v1/webhooks/payment')
      .set('x-webhook-signature', `sha256=${sig}`)
      .send(payload);
    expect(first.status).toBe(200);
    expect(first.body.status).toBe('PROCESSED');

    const dup = await request(app)
      .post('/api/v1/webhooks/payment')
      .set('x-webhook-signature', `sha256=${sig}`)
      .send(payload);
    expect(dup.status).toBe(200);
    expect(dup.body.status).toBe('DUPLICATE_IGNORED');
  });

  it('enforces seller isolation and customer order privacy', async () => {
    const seller2Token = await loginAs('seller2@marketsphere.local', 'SellerPass123!');
    const customer1Token = await loginAs('customer@marketsphere.local', 'CustomerPass123!');
    const customer2Token = await loginAs('customer2@marketsphere.local', 'CustomerPass123!');

    // Seller 2 cannot modify Seller 1's product
    const editRes = await request(app)
      .patch('/api/v1/catalog/products/prod-anc-1')
      .set('Authorization', `Bearer ${seller2Token}`)
      .send({ title: 'Hijacked Title' });
    expect(editRes.status).toBe(403);

    // Customer 1 creates order; Customer 2 cannot view it
    const orderRes = await request(app)
      .post('/api/v1/checkout')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        idempotencyKey: 'privacy-order-1',
        shippingAddress: { line1: '1 Main', city: 'NY', country: 'US', postalCode: '10001' },
        items: [{ variantId: 'var-aero-blk', quantity: 1 }],
      });
    expect(orderRes.status).toBe(201);

    const viewRes = await request(app)
      .get(`/api/v1/orders/${orderRes.body.order.id}`)
      .set('Authorization', `Bearer ${customer2Token}`);
    expect(viewRes.status).toBe(403);
  });
});
