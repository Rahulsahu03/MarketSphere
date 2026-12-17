import { PrismaClient, UserRole, SellerStatus } from '@prisma/client';
import crypto from 'crypto';

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

async function main() {
  console.log('Seeding MarketSphere database...');

  // 1. Users across all 5 required roles
  const admin = await prisma.user.upsert({
    where: { email: 'admin@marketsphere.local' },
    update: {},
    create: {
      email: 'admin@marketsphere.local',
      name: 'Marketplace Admin',
      passwordHash: hashPassword('AdminPass123!'),
      role: UserRole.ADMIN,
    },
  });

  const sellerUser1 = await prisma.user.upsert({
    where: { email: 'seller1@marketsphere.local' },
    update: {},
    create: {
      email: 'seller1@marketsphere.local',
      name: 'Apex Electronics',
      passwordHash: hashPassword('SellerPass123!'),
      role: UserRole.SELLER,
    },
  });

  const sellerUser2 = await prisma.user.upsert({
    where: { email: 'seller2@marketsphere.local' },
    update: {},
    create: {
      email: 'seller2@marketsphere.local',
      name: 'Nordic Home Goods',
      passwordHash: hashPassword('SellerPass123!'),
      role: UserRole.SELLER,
    },
  });

  const customer1 = await prisma.user.upsert({
    where: { email: 'customer@marketsphere.local' },
    update: {},
    create: {
      email: 'customer@marketsphere.local',
      name: 'Alice Customer',
      passwordHash: hashPassword('CustomerPass123!'),
      role: UserRole.CUSTOMER,
    },
  });

  await prisma.user.upsert({
    where: { email: 'warehouse@marketsphere.local' },
    update: {},
    create: {
      email: 'warehouse@marketsphere.local',
      name: 'Warehouse Operator',
      passwordHash: hashPassword('WarehousePass123!'),
      role: UserRole.WAREHOUSE_OPERATOR,
    },
  });

  await prisma.user.upsert({
    where: { email: 'support@marketsphere.local' },
    update: {},
    create: {
      email: 'support@marketsphere.local',
      name: 'Support Agent',
      passwordHash: hashPassword('SupportPass123!'),
      role: UserRole.SUPPORT_AGENT,
    },
  });

  // 2. Sellers & Warehouses
  const seller1 = await prisma.seller.upsert({
    where: { slug: 'apex-electronics' },
    update: {},
    create: {
      userId: sellerUser1.id,
      businessName: 'Apex Electronics Ltd',
      slug: 'apex-electronics',
      commissionRate: 0.12,
      status: SellerStatus.APPROVED,
      payoutAccount: 'acct_sandbox_apex_001',
    },
  });

  const seller2 = await prisma.seller.upsert({
    where: { slug: 'nordic-home' },
    update: {},
    create: {
      userId: sellerUser2.id,
      businessName: 'Nordic Home Goods',
      slug: 'nordic-home',
      commissionRate: 0.10,
      status: SellerStatus.APPROVED,
      payoutAccount: 'acct_sandbox_nordic_002',
    },
  });

  const wh1 = await prisma.warehouse.upsert({
    where: { code: 'WH-US-EAST-1' },
    update: {},
    create: {
      sellerId: seller1.id,
      name: 'US East Fulfillment Center',
      code: 'WH-US-EAST-1',
      region: 'us-east',
    },
  });

  const wh2 = await prisma.warehouse.upsert({
    where: { code: 'WH-EU-WEST-1' },
    update: {},
    create: {
      sellerId: seller2.id,
      name: 'EU West Hub',
      code: 'WH-EU-WEST-1',
      region: 'eu-west',
    },
  });

  // 3. Products, Variants & Inventory
  const productsData = [
    {
      sellerId: seller1.id,
      warehouseId: wh1.id,
      title: 'AeroPro Wireless ANC Headphones',
      slug: 'aeropro-wireless-anc-headphones',
      description: 'Active noise cancelling over-ear headphones with 40h battery and USB-C fast charge.',
      category: 'Electronics',
      variants: [
        { sku: 'AERO-BLK-01', name: 'Matte Black', priceCents: 19900, stock: 25 },
        { sku: 'AERO-SLV-01', name: 'Silver', priceCents: 20900, stock: 12 },
      ],
    },
    {
      sellerId: seller1.id,
      warehouseId: wh1.id,
      title: 'KeyCraft Mechanical Keyboard 75%',
      slug: 'keycraft-mechanical-keyboard-75',
      description: 'Hot-swappable gasket mount mechanical keyboard with PBT keycaps.',
      category: 'Electronics',
      variants: [
        { sku: 'KEYC-BRN-75', name: 'Tactile Brown', priceCents: 12900, stock: 15 },
        { sku: 'KEYC-RED-75', name: 'Linear Red', priceCents: 12900, stock: 1 }, // Last item for concurrency testing!
      ],
    },
    {
      sellerId: seller2.id,
      warehouseId: wh2.id,
      title: 'Fjord Ceramic Pour-Over Kettle',
      slug: 'fjord-ceramic-pour-over-kettle',
      description: 'Precision gooseneck kettle with temperature hold for specialty coffee.',
      category: 'Home & Kitchen',
      variants: [
        { sku: 'FJORD-WHT-08', name: 'Chalk White 800ml', priceCents: 7900, stock: 40 },
      ],
    },
  ];

  for (const p of productsData) {
    const prod = await prisma.product.upsert({
      where: { slug: p.slug },
      update: {},
      create: {
        sellerId: p.sellerId,
        title: p.title,
        slug: p.slug,
        description: p.description,
        category: p.category,
        isActive: true,
      },
    });

    for (const v of p.variants) {
      const variant = await prisma.variant.upsert({
        where: { sku: v.sku },
        update: {},
        create: {
          productId: prod.id,
          sku: v.sku,
          name: v.name,
          priceCents: v.priceCents,
          attributes: { variant: v.name },
        },
      });

      const inv = await prisma.inventory.upsert({
        where: {
          variantId_warehouseId: {
            variantId: variant.id,
            warehouseId: p.warehouseId,
          },
        },
        update: {},
        create: {
          variantId: variant.id,
          warehouseId: p.warehouseId,
          onHand: v.stock,
          reserved: 0,
        },
      });

      await prisma.stockLedger.upsert({
        where: { idempotencyKey: `seed-${v.sku}` },
        update: {},
        create: {
          inventoryId: inv.id,
          movementType: 'RESTOCK',
          quantityDelta: v.stock,
          idempotencyKey: `seed-${v.sku}`,
          note: 'Initial seed stock',
        },
      });
    }
  }

  // 4. Discounts
  await prisma.discount.upsert({
    where: { code: 'WELCOME10' },
    update: {},
    create: {
      code: 'WELCOME10',
      type: 'PERCENTAGE',
      value: 10,
      minOrderCents: 5000,
      maxUses: 1000,
      perUserLimit: 1,
      isActive: true,
    },
  });

  // 5. Seed AI Document Chunks (Tenant & Role-aware RAG knowledge)
  const chunks = [
    {
      id: 'chunk-policy-returns-001',
      tenantId: 'global',
      accessScope: 'PUBLIC',
      allowedRoles: ['CUSTOMER', 'SELLER', 'SUPPORT_AGENT', 'ADMIN'],
      sourceType: 'POLICY',
      sourceRef: 'doc:returns-policy',
      chunkIndex: 0,
      content: 'MarketSphere 30-Day Return Policy: Customers may request a return within 30 days of delivery for unused items in original packaging. Refunds are processed idempotently to the original payment method within 3-5 business days after warehouse receipt.',
    },
    {
      id: 'chunk-seller-commission-001',
      tenantId: seller1.id,
      accessScope: 'SELLER',
      allowedRoles: ['SELLER', 'ADMIN'],
      sourceType: 'POLICY',
      sourceRef: 'doc:seller-settlements',
      chunkIndex: 0,
      content: 'Seller Settlement Schedule: Approved sellers receive weekly payouts every Friday. Platform commission (default 10%-12%) is deducted per order item at capture time.',
    },
  ];

  for (const c of chunks) {
    await prisma.aiDocumentChunk.upsert({
      where: { id: c.id },
      update: {},
      create: c,
    });
  }

  console.log('Seed completed successfully.', { adminId: admin.id, customerId: customer1.id });
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
