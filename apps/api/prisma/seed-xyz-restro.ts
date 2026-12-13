import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const XYZ_LOGO_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#2D4230"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="Georgia,serif" font-size="24" font-weight="700" fill="#FAF7F2">XYZ</text></svg>`,
  );

async function main() {
  console.log('Upserting XYZ Restro storefront without resetting existing data...');
  const staffPass = await bcrypt.hash('Staff@123', 10);

  let tenant = await prisma.tenant.findUnique({ where: { slug: 'xyz-restro' } });
  if (!tenant) {
    tenant = await prisma.tenant.create({
      data: {
        name: 'XYZ Restro',
        slug: 'xyz-restro',
        tagline: 'Seasonal Kitchen & Wood-Fired Table',
        brandColor: '#2D4230',
        accentColor: '#B85035',
        surfaceColor: '#FAF7F2',
        fontHeading: 'Fraunces',
        logoUrl: XYZ_LOGO_SVG,
        faviconUrl: XYZ_LOGO_SVG,
        status: 'ACTIVE',
      },
    });
  } else {
    tenant = await prisma.tenant.update({
      where: { id: tenant.id },
      data: {
        name: 'XYZ Restro',
        tagline: 'Seasonal Kitchen & Wood-Fired Table',
        brandColor: '#2D4230',
        accentColor: '#B85035',
        surfaceColor: '#FAF7F2',
        fontHeading: 'Fraunces',
        logoUrl: XYZ_LOGO_SVG,
        faviconUrl: XYZ_LOGO_SVG,
      },
    });
  }

  const existingSub = await prisma.subscription.findFirst({ where: { tenantId: tenant.id } });
  if (!existingSub) {
    await prisma.subscription.create({
      data: {
        tenantId: tenant.id,
        planName: 'GROWTH',
        billingCycle: 'MONTHLY',
        priceInr: 4999,
        maxOutlets: 5,
        status: 'ACTIVE',
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });
  }

  let outlet = await prisma.outlet.findFirst({ where: { tenantId: tenant.id } });
  if (!outlet) {
    outlet = await prisma.outlet.create({
      data: {
        tenantId: tenant.id,
        name: 'Jubilee Courtyard',
        address: 'Road No. 36, Jubilee Hills, Hyderabad 500033',
        phone: '+91 40 2355 8100',
        gstNumber: '36AAACX4821M1Z5',
        taxRatePct: 5.0,
        serviceChargePct: 5.0,
        currency: 'INR',
      },
    });
  }

  const staffSpecs = [
    { email: 'owner@xyzrestro.io', name: 'Meera Deshmukh', role: 'OWNER' },
    { email: 'chef@xyzrestro.io', name: 'Chef Arjun Menon', role: 'CHEF' },
    { email: 'waiter@xyzrestro.io', name: 'Devika Rao', role: 'WAITER' },
    { email: 'cashier@xyzrestro.io', name: 'Siddharth Joshi', role: 'CASHIER' },
  ];

  let waiterId: string | null = null;
  for (const s of staffSpecs) {
    const existing = await prisma.user.findUnique({ where: { email: s.email } });
    if (!existing) {
      const u = await prisma.user.create({
        data: {
          tenantId: tenant.id,
          outletId: outlet.id,
          name: s.name,
          email: s.email,
          passwordHash: staffPass,
          role: s.role,
        },
      });
      if (s.role === 'WAITER') waiterId = u.id;
    } else if (s.role === 'WAITER') {
      waiterId = existing.id;
    }
  }

  for (let i = 1; i <= 4; i++) {
    const code = `T-0${i}`;
    let table = await prisma.table.findUnique({
      where: { outletId_code: { outletId: outlet.id, code } },
    });
    if (!table) {
      table = await prisma.table.create({
        data: {
          tenantId: tenant.id,
          outletId: outlet.id,
          code,
          name: i <= 2 ? `Olive Courtyard ${i}` : `Hearth Table ${i}`,
          capacity: i <= 2 ? 2 : 4,
          status: 'AVAILABLE',
          waiterId,
        },
      });
    }
    const token = `qr-xyz-t0${i}`;
    const existingQr = await prisma.qRToken.findUnique({ where: { token } });
    if (!existingQr) {
      await prisma.qRToken.create({
        data: {
          tenantId: tenant.id,
          outletId: outlet.id,
          tableId: table.id,
          token,
          isActive: true,
        },
      });
    }
  }

  const existingCats = await prisma.menuCategory.count({ where: { outletId: outlet.id } });
  if (existingCats === 0) {
    const cat1 = await prisma.menuCategory.create({
      data: { tenantId: tenant.id, outletId: outlet.id, name: 'Small Plates', sortOrder: 1 },
    });
    const cat2 = await prisma.menuCategory.create({
      data: { tenantId: tenant.id, outletId: outlet.id, name: 'Wood-Fired Mains', sortOrder: 2 },
    });
    const cat3 = await prisma.menuCategory.create({
      data: { tenantId: tenant.id, outletId: outlet.id, name: 'Sides & Sourdough', sortOrder: 3 },
    });
    const cat4 = await prisma.menuCategory.create({
      data: { tenantId: tenant.id, outletId: outlet.id, name: 'Coolers & Desserts', sortOrder: 4 },
    });

    await prisma.menuItem.create({
      data: {
        tenantId: tenant.id,
        outletId: outlet.id,
        categoryId: cat1.id,
        name: 'Charred Burrata & Heirloom Tomato',
        description: 'Creamy burrata over blistered cherry tomatoes, basil oil, and toasted pine nuts.',
        price: 460,
        dietary: 'VEG',
        prepTimeMin: 10,
        imageUrl: 'https://images.unsplash.com/photo-1595295333158-4742f28fbd85?w=600&q=80',
        modifiers: {
          create: [
            { tenantId: tenant.id, name: 'Add Sourdough Crostini', priceDelta: 60 },
            { tenantId: tenant.id, name: 'Balsamic Glaze', priceDelta: 0 },
          ],
        },
      },
    });

    await prisma.menuItem.create({
      data: {
        tenantId: tenant.id,
        outletId: outlet.id,
        categoryId: cat1.id,
        name: 'Crispy Lotus Stem & Tamarind',
        description: 'Thinly sliced lotus root glazed in roasted chilli, curry leaf, and jaggery.',
        price: 340,
        dietary: 'VEGAN',
        prepTimeMin: 12,
        imageUrl: 'https://images.unsplash.com/photo-1541014741259-de529411b96a?w=600&q=80',
      },
    });

    await prisma.menuItem.create({
      data: {
        tenantId: tenant.id,
        outletId: outlet.id,
        categoryId: cat2.id,
        name: 'Herb-Crusted Roast Chicken',
        description: 'Half spring chicken roasted over oak embers with rosemary jus and confit garlic.',
        price: 620,
        dietary: 'NON_VEG',
        prepTimeMin: 20,
        imageUrl: 'https://images.unsplash.com/photo-1598103442097-8b74394b95c6?w=600&q=80',
        modifiers: {
          create: [{ tenantId: tenant.id, name: 'Extra Rosemary Jus', priceDelta: 40 }],
        },
      },
    });

    await prisma.menuItem.create({
      data: {
        tenantId: tenant.id,
        outletId: outlet.id,
        categoryId: cat2.id,
        name: 'Wild Mushroom & Truffle Risotto',
        description: 'Carnaroli rice slow-cooked with porcini stock, thyme, and aged parmesan.',
        price: 540,
        dietary: 'VEG',
        prepTimeMin: 18,
        imageUrl: 'https://images.unsplash.com/photo-1476124369491-e7addf5db371?w=600&q=80',
      },
    });

    await prisma.menuItem.create({
      data: {
        tenantId: tenant.id,
        outletId: outlet.id,
        categoryId: cat3.id,
        name: 'Wood-Fired Garlic Flatbread',
        description: '48-hour fermented dough brushed with confit garlic butter and sea salt.',
        price: 180,
        dietary: 'VEG',
        prepTimeMin: 8,
        imageUrl: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=600&q=80',
      },
    });

    await prisma.menuItem.create({
      data: {
        tenantId: tenant.id,
        outletId: outlet.id,
        categoryId: cat4.id,
        name: 'Yuzu & Rosemary Spritz',
        description: 'Bright citrus shrub, muddled rosemary, and chilled sparkling water.',
        price: 210,
        dietary: 'VEGAN',
        prepTimeMin: 4,
        imageUrl: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=600&q=80',
      },
    });

    await prisma.menuItem.create({
      data: {
        tenantId: tenant.id,
        outletId: outlet.id,
        categoryId: cat4.id,
        name: 'Burnt Basque Cheesecake',
        description: 'Caramelised crust with a velvety vanilla bean centre.',
        price: 360,
        dietary: 'VEG',
        isAvailable: false,
        lowStock: true,
        prepTimeMin: 5,
        imageUrl: 'https://images.unsplash.com/photo-1533134242443-d4fd215305ad?w=600&q=80',
      },
    });
  }

  console.log('XYZ Restro ready! QR tokens: qr-xyz-t01 .. qr-xyz-t04 | Storefront: /r/xyz-restro');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
