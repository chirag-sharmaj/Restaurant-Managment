import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const IMG = (file: string) => `/restaurants/shiivaaye-snack-hub/food/${file}`;

interface ItemSeed {
  name: string;
  price: number;
  description?: string;
  image: string;
  prepTimeMin?: number;
  modifiers?: Array<{ name: string; priceDelta: number }>;
}

interface CategorySeed {
  name: string;
  description?: string;
  items: ItemSeed[];
}

const PIZZA_ADDONS = [
  { name: 'Extra Topping', priceDelta: 20 },
  { name: 'Extra Cheese', priceDelta: 30 },
  { name: 'Extra Paneer Cubes', priceDelta: 30 },
];

const CHEESE_SLICE_ADDON = [{ name: 'Extra Cheese Slice', priceDelta: 20 }];

const MENU: CategorySeed[] = [
  {
    name: 'Pizza Yo Yo (8 Inch)',
    description: 'Cheesy · Fun-loaded · Crowd favourites',
    items: [
      { name: 'Onion Pizza', price: 89, description: 'Veg single topping (8 inch)', image: IMG('pizza.jpg'), prepTimeMin: 14, modifiers: PIZZA_ADDONS },
      { name: 'Tomato Pizza', price: 89, description: 'Veg single topping (8 inch)', image: IMG('pizza.jpg'), prepTimeMin: 14, modifiers: PIZZA_ADDONS },
      { name: 'Capsicum Pizza', price: 89, description: 'Veg single topping (8 inch)', image: IMG('pizza.jpg'), prepTimeMin: 14, modifiers: PIZZA_ADDONS },
      { name: 'Golden Corn Pizza', price: 89, description: 'Veg single topping (8 inch)', image: IMG('pizza.jpg'), prepTimeMin: 14, modifiers: PIZZA_ADDONS },
      { name: 'Margherita Pizza', price: 110, description: 'Classic mozzarella & tomato base (8 inch)', image: IMG('margherita.jpg'), prepTimeMin: 14, modifiers: PIZZA_ADDONS },
    ],
  },
  {
    name: 'Veg Special Pizza',
    items: [
      { name: 'Corn & Tomato Pizza', price: 109, image: IMG('pizza.jpg'), prepTimeMin: 15, modifiers: PIZZA_ADDONS },
      { name: 'OTC Pizza', price: 119, description: 'Onion, tomato & capsicum', image: IMG('pizza.jpg'), prepTimeMin: 15, modifiers: PIZZA_ADDONS },
      { name: 'Paneer Cheese Pizza', price: 130, image: IMG('pizza.jpg'), prepTimeMin: 16, modifiers: PIZZA_ADDONS },
      { name: 'Veg Peppy Pizza', price: 135, image: IMG('pizza.jpg'), prepTimeMin: 16, modifiers: PIZZA_ADDONS },
      { name: 'Double Cheese Pizza', price: 139, image: IMG('margherita.jpg'), prepTimeMin: 16, modifiers: PIZZA_ADDONS },
      { name: 'Supreme Garden Fresh Pizza', price: 160, image: IMG('pizza.jpg'), prepTimeMin: 18, modifiers: PIZZA_ADDONS },
      { name: 'Tandoori Paneer Pizza', price: 179, image: IMG('pizza.jpg'), prepTimeMin: 18, modifiers: PIZZA_ADDONS },
      { name: 'Shiivaaye Special Pizza', price: 199, image: IMG('pizza.jpg'), prepTimeMin: 18, modifiers: PIZZA_ADDONS },
    ],
  },
  {
    name: 'Garlic Bread & Kulhad Pizza',
    items: [
      { name: 'Kulhad Pizza', price: 79, image: IMG('kulhad-pizza.jpg'), prepTimeMin: 12 },
      { name: 'Paneer Kulhad Pizza', price: 99, image: IMG('kulhad-pizza.jpg'), prepTimeMin: 12 },
      { name: 'Garlic Bread (5 pcs)', price: 79, image: IMG('garlic-bread.jpg'), prepTimeMin: 10 },
      { name: 'Masala Garlic Bread (5 pcs)', price: 99, image: IMG('garlic-bread.jpg'), prepTimeMin: 10 },
    ],
  },
  {
    name: 'French Fries',
    items: [
      { name: 'Regular Fries', price: 69, description: 'Medium (₹69) · Large (₹89)', image: IMG('fries.jpg'), prepTimeMin: 8, modifiers: [{ name: 'Size: Large', priceDelta: 20 }] },
      { name: 'Peri-Peri Fries', price: 79, description: 'Medium (₹79) · Large (₹109)', image: IMG('peri-fries.jpg'), prepTimeMin: 8, modifiers: [{ name: 'Size: Large', priceDelta: 30 }] },
      { name: 'Cheese Loaded Fries', price: 105, description: 'Medium (₹105) · Large (₹129)', image: IMG('peri-fries.jpg'), prepTimeMin: 10, modifiers: [{ name: 'Size: Large', priceDelta: 24 }] },
      { name: 'Pizza Puff', price: 49, image: IMG('spring-rolls.jpg'), prepTimeMin: 8 },
    ],
  },
  {
    name: 'Snacks & Quick Bites',
    description: 'Golden · Crispy · Irresistible',
    items: [
      { name: 'Kurkure Bhel', price: 59, image: IMG('corn-chaat.jpg'), prepTimeMin: 6 },
      { name: 'Spring Roll (6 pcs)', price: 79, image: IMG('spring-rolls.jpg'), prepTimeMin: 10 },
    ],
  },
  {
    name: 'Nachos',
    items: [
      { name: 'Nachos', price: 69, image: IMG('nachos.jpg'), prepTimeMin: 7 },
      { name: 'Cheesy Loaded Nachos', price: 89, image: IMG('nachos.jpg'), prepTimeMin: 9 },
    ],
  },
  {
    name: 'Wraps',
    items: [
      { name: 'Aloo Tikki Wrap', price: 89, image: IMG('wrap.jpg'), prepTimeMin: 10 },
      { name: 'Mexican Crunchy Wrap', price: 99, image: IMG('wrap.jpg'), prepTimeMin: 10 },
      { name: 'Veggie Loaded Wrap', price: 109, image: IMG('wrap.jpg'), prepTimeMin: 11 },
      { name: 'Cheese Masala Wrap', price: 120, image: IMG('wrap.jpg'), prepTimeMin: 11 },
      { name: 'Shiivaaye Special Wrap', price: 149, image: IMG('wrap.jpg'), prepTimeMin: 12 },
    ],
  },
  {
    name: 'Chai-Coffee Mood',
    description: 'Freshly brewed · Aromatic · Soul-soothing',
    items: [
      { name: 'Ginger Tea', price: 25, image: IMG('chai.jpg'), prepTimeMin: 5 },
      { name: 'Elaichi Tea', price: 30, image: IMG('chai.jpg'), prepTimeMin: 5 },
      { name: 'Masala Tea', price: 35, image: IMG('chai.jpg'), prepTimeMin: 6 },
      { name: 'Lemon Tea', price: 30, image: IMG('chai.jpg'), prepTimeMin: 5 },
      { name: 'Hot Coffee', price: 35, image: IMG('hot-coffee.jpg'), prepTimeMin: 6 },
      { name: 'Hot Chocolate', price: 65, image: IMG('hot-coffee.jpg'), prepTimeMin: 7 },
    ],
  },
  {
    name: 'Burger Bae & Street Vibes',
    description: 'Juicy · Desi favourites · Total paisa-vasool',
    items: [
      { name: 'Aloo Tikki Burger', price: 55, image: IMG('burger.jpg'), prepTimeMin: 9, modifiers: CHEESE_SLICE_ADDON },
      { name: 'Crunchy Masala Burger', price: 69, image: IMG('burger.jpg'), prepTimeMin: 10, modifiers: CHEESE_SLICE_ADDON },
      { name: 'Mexican Crunchy Burger', price: 79, image: IMG('burger.jpg'), prepTimeMin: 10, modifiers: CHEESE_SLICE_ADDON },
      { name: 'Paneer Burger', price: 109, image: IMG('burger.jpg'), prepTimeMin: 12, modifiers: CHEESE_SLICE_ADDON },
      { name: 'Double Patty Burger', price: 99, image: IMG('burger.jpg'), prepTimeMin: 12, modifiers: CHEESE_SLICE_ADDON },
      { name: 'Shiivaaye Spicy Burger', price: 109, image: IMG('burger.jpg'), prepTimeMin: 12, modifiers: CHEESE_SLICE_ADDON },
    ],
  },
  {
    name: 'Sandwiches',
    description: 'Grilled to perfection · Loaded with goodness',
    items: [
      { name: 'Veg Sandwich (Not Grilled)', price: 55, image: IMG('sandwich.jpg'), prepTimeMin: 7, modifiers: CHEESE_SLICE_ADDON },
      { name: 'Veg Grill Sandwich', price: 65, image: IMG('sandwich.jpg'), prepTimeMin: 9, modifiers: CHEESE_SLICE_ADDON },
      { name: 'Cheese and Corn Sandwich', price: 75, image: IMG('sandwich.jpg'), prepTimeMin: 10, modifiers: CHEESE_SLICE_ADDON },
      { name: 'Paneer Cheese Sandwich', price: 109, image: IMG('sandwich.jpg'), prepTimeMin: 11, modifiers: CHEESE_SLICE_ADDON },
      { name: 'Tandoori Sandwich', price: 109, image: IMG('sandwich.jpg'), prepTimeMin: 11, modifiers: CHEESE_SLICE_ADDON },
      { name: 'Makhani Sandwich', price: 109, image: IMG('sandwich.jpg'), prepTimeMin: 11, modifiers: CHEESE_SLICE_ADDON },
    ],
  },
  {
    name: 'Shiivaaye Thanda Fun Zone',
    description: 'Chilled · Refreshing · Perfectly balanced',
    items: [
      { name: 'Cold Coffee', price: 55, image: IMG('cold-coffee.jpg'), prepTimeMin: 5 },
      { name: 'Cold Coffee with Ice Cream & Choco Chips', price: 70, image: IMG('cold-coffee.jpg'), prepTimeMin: 6 },
      { name: 'Hazelnut Cold Coffee with Ice Cream & Choco Chips', price: 109, image: IMG('cold-coffee.jpg'), prepTimeMin: 6 },
      { name: 'Caramel Cold Coffee with Ice Cream & Choco Chips', price: 109, image: IMG('cold-coffee.jpg'), prepTimeMin: 6 },
    ],
  },
  {
    name: 'Milk Shakes',
    items: [
      { name: 'Vanilla Shake', price: 60, image: IMG('milkshake.jpg'), prepTimeMin: 5 },
      { name: 'Strawberry Shake', price: 65, image: IMG('milkshake.jpg'), prepTimeMin: 5 },
      { name: 'Mango Shake', price: 65, image: IMG('milkshake.jpg'), prepTimeMin: 5 },
      { name: 'Chocolate Shake', price: 65, image: IMG('milkshake.jpg'), prepTimeMin: 5 },
      { name: 'Butterscotch Shake', price: 65, image: IMG('milkshake.jpg'), prepTimeMin: 5 },
      { name: 'Oreo Shake', price: 70, image: IMG('milkshake.jpg'), prepTimeMin: 6 },
      { name: 'KitKat Shake', price: 70, image: IMG('milkshake.jpg'), prepTimeMin: 6 },
      { name: 'Brownie Shake', price: 95, image: IMG('milkshake.jpg'), prepTimeMin: 6 },
    ],
  },
  {
    name: 'Ice Tea',
    items: [
      { name: 'Lemon Mint Ice Tea', price: 69, image: IMG('iced-tea.jpg'), prepTimeMin: 4 },
      { name: 'Watermelon Iced Tea', price: 69, image: IMG('iced-tea.jpg'), prepTimeMin: 4 },
      { name: 'Orange Ice Tea', price: 69, image: IMG('iced-tea.jpg'), prepTimeMin: 4 },
      { name: 'Strawberry Ice Tea', price: 69, image: IMG('iced-tea.jpg'), prepTimeMin: 4 },
      { name: 'Peach Ice Tea', price: 69, image: IMG('iced-tea.jpg'), prepTimeMin: 4 },
    ],
  },
  {
    name: 'Mocktails',
    items: [
      { name: 'Virgin Mojito', price: 69, image: IMG('mojito.jpg'), prepTimeMin: 5 },
      { name: 'Blue Lagoon', price: 69, image: IMG('mojito.jpg'), prepTimeMin: 5 },
      { name: 'Masala Lemonade Mojito', price: 79, image: IMG('mojito.jpg'), prepTimeMin: 5 },
      { name: 'Orange Mojito', price: 79, image: IMG('mojito.jpg'), prepTimeMin: 5 },
      { name: 'Strawberry Mojito', price: 79, image: IMG('mojito.jpg'), prepTimeMin: 5 },
      { name: 'Peach Mojito', price: 79, image: IMG('mojito.jpg'), prepTimeMin: 5 },
      { name: 'Watermelon Mojito', price: 79, image: IMG('mojito.jpg'), prepTimeMin: 5 },
    ],
  },
  {
    name: 'Momos',
    description: 'Steamy · Comfort bowls · Street-style',
    items: [
      { name: 'Fried Momos (6 pieces)', price: 79, image: IMG('momos.jpg'), prepTimeMin: 10 },
      { name: 'Kurkure Momos (6 pieces)', price: 99, image: IMG('momos.jpg'), prepTimeMin: 12 },
      { name: 'Paneer Momos (6 pieces)', price: 129, image: IMG('momos.jpg'), prepTimeMin: 12 },
    ],
  },
  {
    name: 'Maggi',
    items: [
      { name: 'Bachelor Maggi (Regular Maggi)', price: 45, image: IMG('maggi.jpg'), prepTimeMin: 7 },
      { name: 'Veggie Masala Maggi', price: 55, image: IMG('maggi.jpg'), prepTimeMin: 8 },
      { name: 'Desi Makhani Maggi', price: 65, image: IMG('maggi.jpg'), prepTimeMin: 9 },
      { name: 'Corn Cheese Maggi', price: 69, image: IMG('maggi.jpg'), prepTimeMin: 9 },
      { name: 'Tandoori Maggi', price: 69, image: IMG('maggi.jpg'), prepTimeMin: 9 },
    ],
  },
  {
    name: 'Pasta',
    items: [
      { name: 'Red Sauce Pasta', price: 99, image: IMG('pasta.jpg'), prepTimeMin: 14 },
      { name: 'White Sauce Pasta', price: 109, image: IMG('pasta.jpg'), prepTimeMin: 14 },
      { name: 'Tandoori Pasta', price: 119, image: IMG('pasta.jpg'), prepTimeMin: 14 },
      { name: 'Pink Sauce Pasta', price: 129, image: IMG('pasta.jpg'), prepTimeMin: 15 },
      { name: 'Makhani Sauce Pasta', price: 139, image: IMG('pasta.jpg'), prepTimeMin: 15 },
    ],
  },
  {
    name: 'Healthy Food',
    items: [
      { name: 'Masala Corn Chaat', price: 59, image: IMG('corn-chaat.jpg'), prepTimeMin: 6 },
      { name: 'Peanut Masala', price: 59, image: IMG('corn-chaat.jpg'), prepTimeMin: 6 },
      { name: 'Peanut Paneer Masala', price: 89, image: IMG('corn-chaat.jpg'), prepTimeMin: 8 },
      { name: 'Paneer Corn Masala', price: 89, image: IMG('corn-chaat.jpg'), prepTimeMin: 8 },
    ],
  },
  {
    name: 'Sweet Cravings',
    description: 'Rich · Indulgent · Sweet endings',
    items: [
      { name: 'Nutella Brownie', price: 89, description: 'Printed on menu as "Nutrela Brownie"', image: IMG('brownie.jpg'), prepTimeMin: 6 },
      { name: 'Choco Lava Cup', price: 49, image: IMG('brownie.jpg'), prepTimeMin: 6 },
    ],
  },
  {
    name: 'Combo Offers',
    items: [
      { name: 'Aloo Tikki Burger + Cold Coffee + Regular Fries (M)', price: 155, image: IMG('combo.jpg'), prepTimeMin: 14 },
      { name: 'Veg Grilled Sandwich + 2 Ginger Tea + Regular Fries (M)', price: 175, image: IMG('combo.jpg'), prepTimeMin: 14 },
      { name: 'OTC Pizza + 2 Cold Coffee + Veg Grilled Sandwich', price: 249, image: IMG('combo.jpg'), prepTimeMin: 18 },
      { name: 'Peppy Paneer Pizza + 2 Cold Coffee with Ice Cream & Choco Chips + Spring Roll', price: 299, image: IMG('combo.jpg'), prepTimeMin: 20 },
      { name: '2 Veg Grilled Sandwich + 4 Cold Coffee + Peppy Paneer Pizza + Peri-Peri Fries (L)', price: 499, image: IMG('combo.jpg'), prepTimeMin: 22 },
    ],
  },
];

async function main() {
  console.log('Configuring Shiivaaye Snack Hub without resetting existing database...');
  const staffPass = await bcrypt.hash('Staff@123', 10);

  // Suspend outdated xyz-restro demo tenant so it is no longer an active restaurant experience
  await prisma.tenant.updateMany({
    where: { slug: 'xyz-restro' },
    data: { status: 'SUSPENDED' },
  });

  let tenant = await prisma.tenant.findUnique({ where: { slug: 'shiivaaye-snack-hub' } });
  if (!tenant) {
    tenant = await prisma.tenant.create({
      data: {
        name: 'Shiivaaye Snack Hub',
        slug: 'shiivaaye-snack-hub',
        tagline: 'One Bite Endless Craving',
        brandColor: '#1F6E6A',
        accentColor: '#B8332A',
        surfaceColor: '#FAF8F5',
        fontHeading: 'Fraunces',
        logoUrl: '/restaurants/shiivaaye-snack-hub/logo.svg',
        faviconUrl: '/restaurants/shiivaaye-snack-hub/logo.svg',
        status: 'ACTIVE',
      },
    });
  } else {
    tenant = await prisma.tenant.update({
      where: { id: tenant.id },
      data: {
        name: 'Shiivaaye Snack Hub',
        tagline: 'One Bite Endless Craving',
        brandColor: '#1F6E6A',
        accentColor: '#B8332A',
        surfaceColor: '#FAF8F5',
        fontHeading: 'Fraunces',
        logoUrl: '/restaurants/shiivaaye-snack-hub/logo.svg',
        faviconUrl: '/restaurants/shiivaaye-snack-hub/logo.svg',
        status: 'ACTIVE',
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
        name: 'Mansarovar, Jaipur',
        address: '122/1(c), Vijay Path, Madhyam Marg, Choraha, Mansarovar, Jaipur, Rajasthan 302020',
        phone: '+91 70233 93356',
        taxRatePct: 5.0,
        serviceChargePct: 0.0,
        currency: 'INR',
      },
    });
  }

  const staffSpecs = [
    { email: 'owner@shiivaaye.io', name: 'Shiivaaye Owner', role: 'OWNER' },
    { email: 'chef@shiivaaye.io', name: 'Shiivaaye Kitchen', role: 'CHEF' },
    { email: 'waiter@shiivaaye.io', name: 'Shiivaaye Server', role: 'WAITER' },
    { email: 'cashier@shiivaaye.io', name: 'Shiivaaye Cashier', role: 'CASHIER' },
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

  for (let i = 1; i <= 6; i++) {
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
          name: i <= 3 ? `Booth ${i}` : `Table ${i}`,
          capacity: i <= 3 ? 4 : 2,
          status: 'AVAILABLE',
          waiterId,
        },
      });
    }
    const token = `qr-shiivaaye-t0${i}`;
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

  // Upsert actual menu categories & items if none exist yet
  const existingCats = await prisma.menuCategory.count({ where: { outletId: outlet.id } });
  if (existingCats === 0) {
    let sortOrder = 1;
    for (const cat of MENU) {
      const createdCat = await prisma.menuCategory.create({
        data: {
          tenantId: tenant.id,
          outletId: outlet.id,
          name: cat.name,
          description: cat.description ?? null,
          sortOrder: sortOrder++,
        },
      });

      for (const item of cat.items) {
        await prisma.menuItem.create({
          data: {
            tenantId: tenant.id,
            outletId: outlet.id,
            categoryId: createdCat.id,
            name: item.name,
            description: item.description ?? null,
            price: item.price,
            imageUrl: item.image,
            dietary: 'VEG',
            isAvailable: true,
            prepTimeMin: item.prepTimeMin ?? 10,
            modifiers: item.modifiers
              ? {
                  create: item.modifiers.map((m) => ({
                    tenantId: tenant!.id,
                    name: m.name,
                    priceDelta: m.priceDelta,
                  })),
                }
              : undefined,
          },
        });
      }
    }
  }

  console.log('Shiivaaye Snack Hub configured! Storefront: /r/shiivaaye-snack-hub | QR: /r/shiivaaye-snack-hub/q/qr-shiivaaye-t01');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
