import crypto from 'crypto';
import { randomUUID as uuidv4 } from 'crypto';
import {
  AiApprovalRecord,
  AiDocumentChunkRecord,
  AiRequestLogRecord,
  AuditLogRecord,
  CartRecord,
  DiscountRecord,
  InventoryRecord,
  OrderRecord,
  PaymentRecord,
  ProductRecord,
  RefreshTokenRecord,
  ReturnRecord,
  ReviewRecord,
  SellerRecord,
  SettlementRecord,
  ShipmentRecord,
  StockLedgerRecord,
  StockReservationRecord,
  UserRecord,
  VariantRecord,
  WarehouseRecord,
  WebhookEventRecord,
} from './types';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(derived, 'hex'));
}

export class InMemoryStore {
  users: UserRecord[] = [];
  refreshTokens: RefreshTokenRecord[] = [];
  sellers: SellerRecord[] = [];
  warehouses: WarehouseRecord[] = [];
  products: ProductRecord[] = [];
  variants: VariantRecord[] = [];
  inventories: InventoryRecord[] = [];
  stockLedger: StockLedgerRecord[] = [];
  reservations: StockReservationRecord[] = [];
  carts: CartRecord[] = [];
  discounts: DiscountRecord[] = [];
  orders: OrderRecord[] = [];
  payments: PaymentRecord[] = [];
  shipments: ShipmentRecord[] = [];
  returns: ReturnRecord[] = [];
  reviews: ReviewRecord[] = [];
  settlements: SettlementRecord[] = [];
  webhookEvents: WebhookEventRecord[] = [];
  auditLogs: AuditLogRecord[] = [];
  aiChunks: AiDocumentChunkRecord[] = [];
  aiRequestLogs: AiRequestLogRecord[] = [];
  aiApprovals: AiApprovalRecord[] = [];

  // Per-variant lock chain to simulate PostgreSQL row-level locking (SELECT ... FOR UPDATE)
  private locks = new Map<string, Promise<void>>();

  constructor() {
    this.seed();
  }

  async withLock<T>(key: string, fn: () => Promise<T> | T): Promise<T> {
    const prev = this.locks.get(key) || Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.locks.set(key, prev.then(() => current));
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  reset() {
    this.users = [];
    this.refreshTokens = [];
    this.sellers = [];
    this.warehouses = [];
    this.products = [];
    this.variants = [];
    this.inventories = [];
    this.stockLedger = [];
    this.reservations = [];
    this.carts = [];
    this.discounts = [];
    this.orders = [];
    this.payments = [];
    this.shipments = [];
    this.returns = [];
    this.reviews = [];
    this.settlements = [];
    this.webhookEvents = [];
    this.auditLogs = [];
    this.aiChunks = [];
    this.aiRequestLogs = [];
    this.aiApprovals = [];
    this.locks.clear();
    this.seed();
  }

  private seed() {
    const now = new Date();
    const adminId = 'usr-admin-1';
    const seller1UserId = 'usr-seller-1';
    const seller2UserId = 'usr-seller-2';
    const customerId = 'usr-customer-1';
    const customer2Id = 'usr-customer-2';
    const warehouseUserId = 'usr-warehouse-1';
    const supportUserId = 'usr-support-1';

    this.users.push(
      { id: adminId, email: 'admin@marketsphere.local', passwordHash: hashPassword('AdminPass123!'), name: 'Marketplace Admin', role: 'ADMIN', isActive: true, createdAt: now },
      { id: seller1UserId, email: 'seller1@marketsphere.local', passwordHash: hashPassword('SellerPass123!'), name: 'Apex Electronics', role: 'SELLER', isActive: true, createdAt: now },
      { id: seller2UserId, email: 'seller2@marketsphere.local', passwordHash: hashPassword('SellerPass123!'), name: 'Nordic Home Goods', role: 'SELLER', isActive: true, createdAt: now },
      { id: customerId, email: 'customer@marketsphere.local', passwordHash: hashPassword('CustomerPass123!'), name: 'Alice Customer', role: 'CUSTOMER', isActive: true, createdAt: now },
      { id: customer2Id, email: 'customer2@marketsphere.local', passwordHash: hashPassword('CustomerPass123!'), name: 'Bob Customer', role: 'CUSTOMER', isActive: true, createdAt: now },
      { id: warehouseUserId, email: 'warehouse@marketsphere.local', passwordHash: hashPassword('WarehousePass123!'), name: 'Warehouse Operator', role: 'WAREHOUSE_OPERATOR', isActive: true, createdAt: now },
      { id: supportUserId, email: 'support@marketsphere.local', passwordHash: hashPassword('SupportPass123!'), name: 'Support Agent', role: 'SUPPORT_AGENT', isActive: true, createdAt: now }
    );

    const seller1Id = 'sel-apex-1';
    const seller2Id = 'sel-nordic-2';
    this.sellers.push(
      { id: seller1Id, userId: seller1UserId, businessName: 'Apex Electronics Ltd', slug: 'apex-electronics', commissionRate: 0.12, status: 'APPROVED', payoutAccount: 'acct_sandbox_apex_001', createdAt: now },
      { id: seller2Id, userId: seller2UserId, businessName: 'Nordic Home Goods', slug: 'nordic-home', commissionRate: 0.10, status: 'APPROVED', payoutAccount: 'acct_sandbox_nordic_002', createdAt: now }
    );

    const wh1Id = 'wh-us-east-1';
    const wh2Id = 'wh-eu-west-1';
    this.warehouses.push(
      { id: wh1Id, sellerId: seller1Id, name: 'US East Fulfillment Center', code: 'WH-US-EAST-1', region: 'us-east' },
      { id: wh2Id, sellerId: seller2Id, name: 'EU West Hub', code: 'WH-EU-WEST-1', region: 'eu-west' }
    );

    const prod1Id = 'prod-anc-1';
    const prod2Id = 'prod-kbd-2';
    const prod3Id = 'prod-ktl-3';
    this.products.push(
      { id: prod1Id, sellerId: seller1Id, title: 'AeroPro Wireless ANC Headphones', slug: 'aeropro-wireless-anc-headphones', description: 'Active noise cancelling over-ear headphones with 40h battery and USB-C fast charge.', category: 'Electronics', isActive: true, createdAt: now },
      { id: prod2Id, sellerId: seller1Id, title: 'KeyCraft Mechanical Keyboard 75%', slug: 'keycraft-mechanical-keyboard-75', description: 'Hot-swappable gasket mount mechanical keyboard with PBT keycaps.', category: 'Electronics', isActive: true, createdAt: now },
      { id: prod3Id, sellerId: seller2Id, title: 'Fjord Ceramic Pour-Over Kettle', slug: 'fjord-ceramic-pour-over-kettle', description: 'Precision gooseneck kettle with temperature hold for specialty coffee.', category: 'Home & Kitchen', isActive: true, createdAt: now }
    );

    const v1 = 'var-aero-blk';
    const v2 = 'var-aero-slv';
    const v3 = 'var-keyc-brn';
    const v4 = 'var-keyc-red'; // 1 unit left -> used in concurrency / overselling tests!
    const v5 = 'var-fjord-wht';
    this.variants.push(
      { id: v1, productId: prod1Id, sku: 'AERO-BLK-01', name: 'Matte Black', attributes: { color: 'Black' }, priceCents: 19900, currency: 'USD', isActive: true },
      { id: v2, productId: prod1Id, sku: 'AERO-SLV-01', name: 'Silver', attributes: { color: 'Silver' }, priceCents: 20900, currency: 'USD', isActive: true },
      { id: v3, productId: prod2Id, sku: 'KEYC-BRN-75', name: 'Tactile Brown', attributes: { switch: 'Brown' }, priceCents: 12900, currency: 'USD', isActive: true },
      { id: v4, productId: prod2Id, sku: 'KEYC-RED-75', name: 'Linear Red', attributes: { switch: 'Red' }, priceCents: 12900, currency: 'USD', isActive: true },
      { id: v5, productId: prod3Id, sku: 'FJORD-WHT-08', name: 'Chalk White 800ml', attributes: { color: 'White' }, priceCents: 7900, currency: 'USD', isActive: true }
    );

    const invSeeds: [string, string, string, number][] = [
      ['inv-1', v1, wh1Id, 25],
      ['inv-2', v2, wh1Id, 12],
      ['inv-3', v3, wh1Id, 15],
      ['inv-4', v4, wh1Id, 1],
      ['inv-5', v5, wh2Id, 40],
    ];
    for (const [id, variantId, warehouseId, onHand] of invSeeds) {
      this.inventories.push({ id, variantId, warehouseId, onHand, reserved: 0, version: 1 });
      this.stockLedger.push({
        id: uuidv4(),
        inventoryId: id,
        movementType: 'RESTOCK',
        quantityDelta: onHand,
        idempotencyKey: `seed-${id}`,
        note: 'Initial seed stock',
        createdAt: now,
      });
    }

    this.discounts.push(
      { id: 'disc-1', code: 'WELCOME10', type: 'PERCENTAGE', value: 10, minOrderCents: 5000, maxUses: 1000, usedCount: 0, perUserLimit: 1, isActive: true },
      { id: 'disc-2', code: 'SAVE20', type: 'FIXED_CENTS', value: 2000, minOrderCents: 10000, maxUses: 500, usedCount: 0, perUserLimit: 1, isActive: true }
    );

    this.aiChunks.push(
      {
        id: 'chunk-policy-returns-001',
        tenantId: 'global',
        accessScope: 'PUBLIC',
        allowedRoles: ['CUSTOMER', 'SELLER', 'WAREHOUSE_OPERATOR', 'SUPPORT_AGENT', 'ADMIN'],
        sourceType: 'POLICY',
        sourceRef: 'doc:returns-policy',
        chunkIndex: 0,
        content: 'MarketSphere 30-Day Return Policy: Customers may request a return within 30 days of delivery for unused items in original packaging. Refunds are processed idempotently within 3-5 business days.',
        embeddingVersion: 'v1',
        isRevoked: false,
      },
      {
        id: 'chunk-seller-commission-001',
        tenantId: seller1Id,
        accessScope: 'SELLER',
        allowedRoles: ['SELLER', 'ADMIN'],
        sourceType: 'POLICY',
        sourceRef: 'doc:seller-settlements',
        chunkIndex: 0,
        content: 'Seller Settlement Schedule: Approved sellers receive weekly payouts every Friday. Platform commission (10%-12%) is deducted per order item at capture time.',
        embeddingVersion: 'v1',
        isRevoked: false,
      },
      {
        id: 'chunk-revoked-001',
        tenantId: 'global',
        accessScope: 'PUBLIC',
        allowedRoles: ['CUSTOMER', 'ADMIN'],
        sourceType: 'POLICY',
        sourceRef: 'doc:legacy-promo',
        chunkIndex: 0,
        content: 'Deprecated 50% off coupon LEGACY50.',
        embeddingVersion: 'v1',
        isRevoked: true,
      }
    );
  }
}

export const store = new InMemoryStore();
