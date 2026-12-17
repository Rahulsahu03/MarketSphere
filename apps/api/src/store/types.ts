export type UserRole = 'CUSTOMER' | 'SELLER' | 'WAREHOUSE_OPERATOR' | 'SUPPORT_AGENT' | 'ADMIN';
export type SellerStatus = 'PENDING' | 'APPROVED' | 'SUSPENDED';
export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAID'
  | 'RESERVED'
  | 'PARTIALLY_FULFILLED'
  | 'FULFILLED'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';
export type PaymentStatus = 'PENDING' | 'AUTHORIZED' | 'CAPTURED' | 'FAILED' | 'REFUNDED';
export type ReservationStatus = 'ACTIVE' | 'COMMITTED' | 'RELEASED' | 'EXPIRED';
export type ReturnStatus = 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'RECEIVED' | 'REFUNDED';
export type SettlementStatus = 'PENDING' | 'PROCESSING' | 'PAID' | 'FAILED';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
}

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface SellerRecord {
  id: string;
  userId: string;
  businessName: string;
  slug: string;
  commissionRate: number;
  status: SellerStatus;
  payoutAccount: string | null;
  createdAt: Date;
}

export interface WarehouseRecord {
  id: string;
  sellerId: string;
  name: string;
  code: string;
  region: string;
}

export interface ProductRecord {
  id: string;
  sellerId: string;
  title: string;
  slug: string;
  description: string;
  category: string;
  isActive: boolean;
  createdAt: Date;
}

export interface VariantRecord {
  id: string;
  productId: string;
  sku: string;
  name: string;
  attributes: Record<string, string>;
  priceCents: number;
  currency: string;
  isActive: boolean;
}

export interface InventoryRecord {
  id: string;
  variantId: string;
  warehouseId: string;
  onHand: number;
  reserved: number;
  version: number;
}

export interface StockLedgerRecord {
  id: string;
  inventoryId: string;
  movementType: 'RESTOCK' | 'RESERVE' | 'RELEASE' | 'COMMIT' | 'RETURN_RESTOCK' | 'ADJUSTMENT';
  quantityDelta: number;
  idempotencyKey: string;
  referenceId?: string;
  note?: string;
  createdAt: Date;
}

export interface StockReservationRecord {
  id: string;
  inventoryId: string;
  orderId?: string;
  cartId?: string;
  quantity: number;
  status: ReservationStatus;
  idempotencyKey: string;
  expiresAt: Date;
  createdAt: Date;
}

export interface CartRecord {
  id: string;
  userId: string;
  items: { variantId: string; quantity: number }[];
  updatedAt: Date;
}

export interface DiscountRecord {
  id: string;
  code: string;
  type: 'PERCENTAGE' | 'FIXED_CENTS';
  value: number;
  minOrderCents: number;
  maxUses: number | null;
  usedCount: number;
  perUserLimit: number;
  isActive: boolean;
}

export interface OrderItemRecord {
  id: string;
  orderId: string;
  variantId: string;
  sellerId: string;
  quantity: number;
  fulfilledQty: number;
  unitPriceCents: number;
  commissionCents: number;
  netSellerCents: number;
}

export interface OrderRecord {
  id: string;
  customerId: string;
  status: OrderStatus;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
  discountCode?: string;
  idempotencyKey: string;
  shippingAddress: Record<string, string>;
  items: OrderItemRecord[];
  createdAt: Date;
  updatedAt: Date;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  provider: string;
  providerPaymentId: string;
  amountCents: number;
  status: PaymentStatus;
  idempotencyKey: string;
  createdAt: Date;
}

export interface ShipmentRecord {
  id: string;
  orderId: string;
  carrier: string;
  trackingNumber: string;
  status: string;
  providerShipmentId?: string;
  createdAt: Date;
}

export interface ReturnRecord {
  id: string;
  orderId: string;
  customerId: string;
  reason: string;
  status: ReturnStatus;
  refundCents: number;
  idempotencyKey: string;
  createdAt: Date;
}

export interface ReviewRecord {
  id: string;
  productId: string;
  userId: string;
  rating: number;
  comment: string;
  createdAt: Date;
}

export interface SettlementRecord {
  id: string;
  sellerId: string;
  periodStart: Date;
  periodEnd: Date;
  grossCents: number;
  feeCents: number;
  netCents: number;
  status: SettlementStatus;
  createdAt: Date;
}

export interface WebhookEventRecord {
  id: string;
  provider: string;
  eventId: string;
  eventType: string;
  payload: unknown;
  processedAt: Date;
}

export interface AuditLogRecord {
  id: string;
  actorId?: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId: string;
  requestId?: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export interface AiDocumentChunkRecord {
  id: string;
  tenantId: string;
  accessScope: 'PUBLIC' | 'CUSTOMER' | 'SELLER' | 'ADMIN';
  allowedRoles: UserRole[];
  sourceType: string;
  sourceRef: string;
  chunkIndex: number;
  content: string;
  embeddingVersion: string;
  isRevoked: boolean;
  retentionUntil?: Date;
}

export interface AiRequestLogRecord {
  id: string;
  correlationId: string;
  userId?: string;
  userRole?: string;
  provider: string;
  model: string;
  promptVersion: string;
  tokensIn: number;
  tokensOut: number;
  latencyMs: number;
  estimatedCost: number;
  status: 'SUCCESS' | 'FALLBACK' | 'ERROR' | 'BLOCKED';
  errorCode?: string;
  createdAt: Date;
}

export interface AiApprovalRecord {
  id: string;
  correlationId: string;
  toolName: string;
  proposedArgs: Record<string, unknown>;
  requestedById: string;
  approvedById?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXECUTED';
  idempotencyKey: string;
  createdAt: Date;
  decidedAt?: Date;
}
