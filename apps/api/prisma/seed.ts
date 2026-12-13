import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding DineFlow database...');

  const adminPass = await bcrypt.hash('Admin@123', 10);
  const staffPass = await bcrypt.hash('Staff@123', 10);

  // Clean existing data in reverse dependency order
  await prisma.auditEvent.deleteMany();
  await prisma.feedback.deleteMany();
  await prisma.receipt.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.bill.deleteMany();
  await prisma.serviceRequest.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.diningSession.deleteMany();
  await prisma.qRToken.deleteMany();
  await prisma.table.deleteMany();
  await prisma.modifier.deleteMany();
  await prisma.menuItem.deleteMany();
  await prisma.menuCategory.deleteMany();
  await prisma.user.deleteMany();
  await prisma.outlet.deleteMany();
  await prisma.subscription.deleteMany();
  await prisma.tenant.deleteMany();

  // 1. Platform Super Admin
  await prisma.user.create({
    data: {
      name: 'Chirag Sharma (Platform Admin)',
      email: 'admin@dineflow.io',
      passwordHash: adminPass,
      role: 'PLATFORM_ADMIN',
    },
  });

  // 2. Tenant 1: Saffron & Ember
  const saffron = await prisma.tenant.create({
    data: {
      name: 'Saffron & Ember',
      slug: 'saffron-ember',
      brandColor: '#b45309',
      status: 'ACTIVE',
    },
  });

  await prisma.subscription.create({
    data: {
      tenantId: saffron.id,
      planName: 'GROWTH',
      billingCycle: 'MONTHLY',
      priceInr: 4999,
      maxOutlets: 5,
      status: 'ACTIVE',
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  });

  const saffronOutlet = await prisma.outlet.create({
    data: {
      tenantId: saffron.id,
      name: 'Indiranagar Flagship',
      address: '100 Feet Road, Indiranagar, Bengaluru 560038',
      phone: '+91 80 4123 9000',
      gstNumber: '29AABCS1429B1ZS',
      taxRatePct: 5.0,
      serviceChargePct: 5.0,
      currency: 'INR',
    },
  });

  const saffronOwner = await prisma.user.create({
    data: {
      tenantId: saffron.id,
      outletId: saffronOutlet.id,
      name: 'Aarav Mehta',
      email: 'owner@saffron.io',
      passwordHash: staffPass,
      role: 'OWNER',
    },
  });

  await prisma.user.create({
    data: {
      tenantId: saffron.id,
      outletId: saffronOutlet.id,
      name: 'Chef Vikram',
      email: 'chef@saffron.io',
      passwordHash: staffPass,
      role: 'CHEF',
    },
  });

  const saffronWaiter = await prisma.user.create({
    data: {
      tenantId: saffron.id,
      outletId: saffronOutlet.id,
      name: 'Rohan Nair',
      email: 'waiter@saffron.io',
      passwordHash: staffPass,
      role: 'WAITER',
    },
  });

  await prisma.user.create({
    data: {
      tenantId: saffron.id,
      outletId: saffronOutlet.id,
      name: 'Priya Verma',
      email: 'cashier@saffron.io',
      passwordHash: staffPass,
      role: 'CASHIER',
    },
  });

  const saffronTables = [];
  for (let i = 1; i <= 6; i++) {
    const code = `T-0${i}`;
    const table = await prisma.table.create({
      data: {
        tenantId: saffron.id,
        outletId: saffronOutlet.id,
        code,
        name: i <= 2 ? `Window Booth ${i}` : `Main Hall ${i}`,
        capacity: i <= 2 ? 2 : i <= 4 ? 4 : 6,
        status: i === 1 ? 'OCCUPIED' : 'AVAILABLE',
        waiterId: saffronWaiter.id,
      },
    });
    await prisma.qRToken.create({
      data: {
        tenantId: saffron.id,
        outletId: saffronOutlet.id,
        tableId: table.id,
        token: `qr-saffron-t0${i}`,
        isActive: true,
      },
    });
    saffronTables.push(table);
  }

  // Saffron Menu Categories & Items
  const catStarters = await prisma.menuCategory.create({
    data: { tenantId: saffron.id, outletId: saffronOutlet.id, name: 'Small Plates & Tandoor', sortOrder: 1 },
  });
  const catMains = await prisma.menuCategory.create({
    data: { tenantId: saffron.id, outletId: saffronOutlet.id, name: 'Signature Mains', sortOrder: 2 },
  });
  const catBreads = await prisma.menuCategory.create({
    data: { tenantId: saffron.id, outletId: saffronOutlet.id, name: 'Breads & Rice', sortOrder: 3 },
  });
  const catDrinks = await prisma.menuCategory.create({
    data: { tenantId: saffron.id, outletId: saffronOutlet.id, name: 'Craft Coolers & Desserts', sortOrder: 4 },
  });

  const paneerTikka = await prisma.menuItem.create({
    data: {
      tenantId: saffron.id,
      outletId: saffronOutlet.id,
      categoryId: catStarters.id,
      name: 'Smoked Malai Paneer Tikka',
      description: 'Charcoal-grilled cottage cheese marinated in saffron, cashew cream, and green cardamom.',
      price: 360,
      dietary: 'VEG',
      prepTimeMin: 14,
      imageUrl: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600&q=80',
      modifiers: {
        create: [
          { tenantId: saffron.id, name: 'Mint Chutney Extra', priceDelta: 20 },
          { tenantId: saffron.id, name: 'Extra Charred', priceDelta: 0 },
        ],
      },
    },
  });

  const chickenSkewers = await prisma.menuItem.create({
    data: {
      tenantId: saffron.id,
      outletId: saffronOutlet.id,
      categoryId: catStarters.id,
      name: 'Ghee Roast Chicken Skewers',
      description: 'Kundapur-spiced tender chicken morsels tossed in clarified butter and curry leaves.',
      price: 420,
      dietary: 'NON_VEG',
      prepTimeMin: 16,
      imageUrl: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=600&q=80',
      modifiers: {
        create: [
          { tenantId: saffron.id, name: 'Mild Spice', priceDelta: 0 },
          { tenantId: saffron.id, name: 'Fiery Guntur', priceDelta: 0 },
        ],
      },
    },
  });

  const dalMakhani = await prisma.menuItem.create({
    data: {
      tenantId: saffron.id,
      outletId: saffronOutlet.id,
      categoryId: catMains.id,
      name: '24-Hour Black Dal Makhani',
      description: 'Slow-simmered urad lentils finished with white butter, fenugreek, and smoked tomato.',
      price: 440,
      dietary: 'VEG',
      prepTimeMin: 12,
      imageUrl: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=600&q=80',
    },
  });

  await prisma.menuItem.create({
    data: {
      tenantId: saffron.id,
      outletId: saffronOutlet.id,
      categoryId: catMains.id,
      name: 'Old Delhi Butter Chicken',
      description: 'Tandoor-roasted chicken tikka simmered in velvety makhani gravy with kasuri methi.',
      price: 540,
      dietary: 'NON_VEG',
      prepTimeMin: 18,
      imageUrl: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=600&q=80',
      modifiers: {
        create: [{ tenantId: saffron.id, name: 'Boneless', priceDelta: 40 }],
      },
    },
  });

  const truffleNaan = await prisma.menuItem.create({
    data: {
      tenantId: saffron.id,
      outletId: saffronOutlet.id,
      categoryId: catBreads.id,
      name: 'Truffle Garlic Naan',
      description: 'Crisp clay-oven flatbread brushed with roasted garlic and white truffle oil.',
      price: 140,
      dietary: 'VEG',
      prepTimeMin: 8,
      imageUrl: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=600&q=80',
    },
  });

  await prisma.menuItem.create({
    data: {
      tenantId: saffron.id,
      outletId: saffronOutlet.id,
      categoryId: catBreads.id,
      name: 'Saffron Jeera Pulao',
      description: 'Aged basmati rice tempered with cumin seeds and Kashmir saffron.',
      price: 260,
      dietary: 'VEGAN',
      prepTimeMin: 10,
      imageUrl: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=600&q=80',
    },
  });

  const kokumFizz = await prisma.menuItem.create({
    data: {
      tenantId: saffron.id,
      outletId: saffronOutlet.id,
      categoryId: catDrinks.id,
      name: 'Kokum & Ginger Fizz',
      description: 'Refreshing coastal kokum reduction with muddled ginger, rock salt, and sparkling soda.',
      price: 190,
      dietary: 'VEGAN',
      prepTimeMin: 5,
      imageUrl: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=600&q=80',
    },
  });

  await prisma.menuItem.create({
    data: {
      tenantId: saffron.id,
      outletId: saffronOutlet.id,
      categoryId: catDrinks.id,
      name: 'Warm Gulab Jamun Cheesecake',
      description: 'Baked pistachio cheesecake topped with cardamom syrup and warm gulab jamun.',
      price: 320,
      dietary: 'VEG',
      isAvailable: false, // Demonstrates unavailable item rule (FR-02)
      lowStock: true,
      prepTimeMin: 8,
    },
  });

  // Sample active session & order on Table T-01
  const activeSession = await prisma.diningSession.create({
    data: {
      tenantId: saffron.id,
      outletId: saffronOutlet.id,
      tableId: saffronTables[0].id,
      sessionToken: 'sess-demo-saffron-t01',
      customerName: 'Ananya Rao',
      customerPhone: '+919876543210',
      guestCount: 2,
      status: 'ACTIVE',
    },
  });

  const bill = await prisma.bill.create({
    data: {
      tenantId: saffron.id,
      outletId: saffronOutlet.id,
      sessionId: activeSession.id,
      billNumber: 'BILL-1001',
      status: 'OPEN',
    },
  });

  await prisma.order.create({
    data: {
      tenantId: saffron.id,
      outletId: saffronOutlet.id,
      sessionId: activeSession.id,
      orderNumber: 'ORD-1001',
      idempotencyKey: 'seed-order-1001',
      status: 'PREPARING',
      notes: 'Serve starters first please',
      acceptedAt: new Date(Date.now() - 5 * 60 * 1000),
      items: {
        create: [
          {
            tenantId: saffron.id,
            menuItemId: paneerTikka.id,
            itemName: paneerTikka.name,
            unitPrice: paneerTikka.price,
            quantity: 1,
            modifiersJson: JSON.stringify([{ name: 'Mint Chutney Extra', priceDelta: 20 }]),
            status: 'PREPARING',
          },
          {
            tenantId: saffron.id,
            menuItemId: kokumFizz.id,
            itemName: kokumFizz.name,
            unitPrice: kokumFizz.price,
            quantity: 2,
            modifiersJson: '[]',
            status: 'READY',
          },
        ],
      },
    },
  });

  // Update bill totals for active session
  const sub = 380 + 380;
  const tax = +(sub * 0.05).toFixed(2);
  const svc = +(sub * 0.05).toFixed(2);
  await prisma.bill.update({
    where: { id: bill.id },
    data: {
      subtotal: sub,
      taxAmount: tax,
      serviceCharge: svc,
      totalAmount: +(sub + tax + svc).toFixed(2),
    },
  });

  // 3. Tenant 2: Brew & Crumb Cafe (for multi-tenant isolation verification)
  const brew = await prisma.tenant.create({
    data: {
      name: 'Brew & Crumb Cafe',
      slug: 'brew-crumb',
      brandColor: '#0f766e',
      status: 'ACTIVE',
    },
  });

  await prisma.subscription.create({
    data: {
      tenantId: brew.id,
      planName: 'STARTER',
      billingCycle: 'MONTHLY',
      priceInr: 1999,
      maxOutlets: 1,
      status: 'ACTIVE',
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  });

  const brewOutlet = await prisma.outlet.create({
    data: {
      tenantId: brew.id,
      name: 'Koramangala Roastery',
      address: '4th Block, Koramangala, Bengaluru 560034',
      phone: '+91 80 4999 2100',
      gstNumber: '29AAACB9921K1Z2',
      taxRatePct: 5.0,
      serviceChargePct: 0.0,
      currency: 'INR',
    },
  });

  await prisma.user.createMany({
    data: [
      {
        tenantId: brew.id,
        outletId: brewOutlet.id,
        name: 'Neha Kapoor',
        email: 'owner@brewcrumb.io',
        passwordHash: staffPass,
        role: 'OWNER',
      },
      {
        tenantId: brew.id,
        outletId: brewOutlet.id,
        name: 'Chef Kabir',
        email: 'chef@brewcrumb.io',
        passwordHash: staffPass,
        role: 'CHEF',
      },
      {
        tenantId: brew.id,
        outletId: brewOutlet.id,
        name: 'Samira Das',
        email: 'waiter@brewcrumb.io',
        passwordHash: staffPass,
        role: 'WAITER',
      },
      {
        tenantId: brew.id,
        outletId: brewOutlet.id,
        name: 'Karan Johar',
        email: 'cashier@brewcrumb.io',
        passwordHash: staffPass,
        role: 'CASHIER',
      },
    ],
  });

  for (let i = 1; i <= 4; i++) {
    const t = await prisma.table.create({
      data: {
        tenantId: brew.id,
        outletId: brewOutlet.id,
        code: `T-0${i}`,
        name: `Patio ${i}`,
        capacity: 4,
      },
    });
    await prisma.qRToken.create({
      data: {
        tenantId: brew.id,
        outletId: brewOutlet.id,
        tableId: t.id,
        token: `qr-brew-t0${i}`,
        isActive: true,
      },
    });
  }

  const brewCat = await prisma.menuCategory.create({
    data: { tenantId: brew.id, outletId: brewOutlet.id, name: 'Artisanal Coffee & Bakery', sortOrder: 1 },
  });

  await prisma.menuItem.createMany({
    data: [
      {
        tenantId: brew.id,
        outletId: brewOutlet.id,
        categoryId: brewCat.id,
        name: 'Single-Origin Pour Over',
        description: 'Chikmagalur estate medium roast brewed to order.',
        price: 220,
        dietary: 'VEGAN',
        prepTimeMin: 6,
      },
      {
        tenantId: brew.id,
        outletId: brewOutlet.id,
        categoryId: brewCat.id,
        name: 'Almond Butter Croissant',
        description: 'Flaky French-butter pastry filled with roasted almond frangipane.',
        price: 240,
        dietary: 'VEG',
        prepTimeMin: 4,
      },
    ],
  });

  await prisma.auditEvent.create({
    data: {
      tenantId: saffron.id,
      outletId: saffronOutlet.id,
      actorUserId: saffronOwner.id,
      actorRole: 'OWNER',
      action: 'OUTLET_ACTIVATED',
      entityType: 'Outlet',
      entityId: saffronOutlet.id,
      reason: 'Initial onboarding complete',
    },
  });

  console.log('Seed complete! Demo accounts:');
  console.log('  Platform Admin: admin@dineflow.io / Admin@123');
  console.log('  Saffron Owner:  owner@saffron.io / Staff@123');
  console.log('  Saffron Chef:   chef@saffron.io / Staff@123');
  console.log('  Saffron Waiter: waiter@saffron.io / Staff@123');
  console.log('  Saffron Cashier:cashier@saffron.io / Staff@123');
  console.log('  Brew Owner:     owner@brewcrumb.io / Staff@123');
  console.log('  QR Tokens:      qr-saffron-t01 .. qr-saffron-t06, qr-brew-t01 .. qr-brew-t04');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
