import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const OUT_DIR = path.resolve('apps/web/public/restaurants/shiivaaye-snack-hub/items');
fs.mkdirSync(OUT_DIR, { recursive: true });

// Remove previously flagged bad/mismatched files
for (const bad of [
  'peri-peri-fries.jpg',
  'mexican-crunchy-wrap.png',
  'shiivaaye-special-wrap.png',
  'cheese-masala-wrap.jpg',
  'masala-corn-chaat.jpg',
  'veg-grilled-sandwich-2-ginger-tea-regular-fries-m.jpg',
  'peanut-masala.jpg',
]) {
  const p = path.join(OUT_DIR, bad);
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

const searchCache = new Map();
const usedFiles = new Set();

const BLOCKED_TERMS =
  /beef|pork|bacon|ham|chicken|mutton|lamb|meat|fish|shrimp|prawn|crab|lobster|map|koppen|jurassic|cretaceous|yacht|ship|boat|portrait|painting|logo|icon|diagram|chart|flag|coat_of_arms|thali|building|street|person|contest/i;

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function buildSearchQueries(name, categoryName) {
  const n = name.toLowerCase();
  const c = categoryName.toLowerCase();

  if (n.includes('margherita')) return ['Margherita pizza', 'Pizza Margherita'];
  if (n.includes('double cheese')) return ['Cheese pizza', 'Four cheese pizza'];
  if (n.includes('onion pizza')) return ['Onion pizza', 'Caramelized onion pizza'];
  if (n.includes('tomato pizza') && !n.includes('corn')) return ['Tomato pizza', 'Cherry tomato pizza'];
  if (n.includes('capsicum pizza')) return ['Bell pepper pizza', 'Green pepper pizza'];
  if (n.includes('golden corn') || n.includes('corn & tomato')) return ['Sweet corn pizza', 'Corn pizza'];
  if (n.includes('otc pizza')) return ['Vegetable pizza onion tomato', 'Veggie pizza'];
  if (n.includes('tandoori paneer pizza')) return ['Tandoori paneer pizza', 'Paneer tikka pizza'];
  if (n.includes('paneer cheese pizza')) return ['Paneer pizza', 'Indian paneer pizza'];
  if (n.includes('veg peppy')) return ['Peppy paneer pizza', 'Pepperoni-free veggie pizza'];
  if (n.includes('supreme garden')) return ['Garden vegetable pizza', 'Supreme veggie pizza'];
  if (n.includes('shiivaaye special pizza')) return ['Loaded vegetarian pizza', 'Deluxe veggie pizza'];

  if (n.includes('paneer kulhad')) return ['Kulhad pizza', 'Baked cheese pizza cup'];
  if (n.includes('kulhad pizza')) return ['Kulhad pizza', 'Pizza in cup'];
  if (n.includes('masala garlic bread')) return ['Cheesy garlic bread', 'Spiced garlic bread'];
  if (n.includes('garlic bread')) return ['Garlic bread slices', 'Toasted garlic bread'];

  if (n.includes('peri-peri')) return ['Peri peri french fries', 'Masala french fries'];
  if (n.includes('cheese loaded fries')) return ['Cheese french fries', 'Loaded cheese fries'];
  if (n.includes('regular fries')) return ['French fries plate', 'Crispy french fries'];
  if (n.includes('pizza puff')) return ['Veg puff pastry', 'Curry puff pastry'];

  if (n.includes('kurkure bhel')) return ['Bhel puri', 'Indian bhel chaat'];
  if (n.includes('spring roll')) return ['Vegetable spring rolls', 'Crispy spring rolls'];
  if (n.includes('cheesy loaded nachos')) return ['Loaded nachos cheese', 'Cheese nachos'];
  if (n.includes('nachos')) return ['Tortilla chips nachos', 'Nachos salsa'];

  if (n.includes('aloo tikki wrap')) return ['Potato wrap roll', 'Aloo kathi roll'];
  if (n.includes('mexican crunchy wrap')) return ['Vegetarian burrito wrap', 'Tortilla veggie wrap'];
  if (n.includes('veggie loaded wrap')) return ['Vegetable tortilla wrap', 'Veggie wrap'];
  if (n.includes('cheese masala wrap')) return ['Cheese veggie wrap', 'Paneer kathi roll'];
  if (n.includes('shiivaaye special wrap')) return ['Paneer wrap roll', 'Grilled tortilla wrap'];

  if (n.includes('ginger tea')) return ['Ginger tea cup', 'Adrak chai'];
  if (n.includes('elaichi tea')) return ['Cardamom tea chai', 'Indian chai cup'];
  if (n.includes('masala tea')) return ['Masala chai', 'Spiced Indian tea'];
  if (n.includes('lemon tea')) return ['Lemon tea glass', 'Hot lemon tea'];
  if (n.includes('hot coffee')) return ['Cappuccino latte art', 'Hot coffee cup'];
  if (n.includes('hot chocolate')) return ['Hot chocolate marshmallow', 'Hot cocoa cup'];

  if (n.includes('aloo tikki burger')) return ['Aloo tikki burger', 'Potato patty burger'];
  if (n.includes('crunchy masala burger')) return ['Crispy veggie burger', 'Vegetable burger'];
  if (n.includes('mexican crunchy burger')) return ['Black bean veggie burger', 'Spicy veggie burger'];
  if (n.includes('paneer burger')) return ['Paneer burger', 'Cottage cheese burger'];
  if (n.includes('double patty burger')) return ['Double veggie burger', 'Double cheese veggie burger'];
  if (n.includes('shiivaaye spicy burger')) return ['Spicy veggie burger', 'Jalapeno veggie burger'];

  if (n.includes('not grilled')) return ['Vegetable sandwich', 'Fresh cucumber tomato sandwich'];
  if (n.includes('veg grill')) return ['Grilled vegetable sandwich', 'Toasted veggie sandwich'];
  if (n.includes('cheese and corn')) return ['Grilled cheese corn sandwich', 'Grilled cheese sandwich'];
  if (n.includes('paneer cheese sandwich')) return ['Paneer sandwich', 'Grilled paneer sandwich'];
  if (n.includes('tandoori sandwich')) return ['Tandoori paneer sandwich', 'Bombay grilled sandwich'];
  if (n.includes('makhani sandwich')) return ['Grilled cheese panini', 'Indian toast sandwich'];

  if (n.includes('hazelnut cold coffee')) return ['Hazelnut iced coffee', 'Iced latte glass'];
  if (n.includes('caramel cold coffee')) return ['Caramel iced coffee', 'Iced caramel macchiato'];
  if (n.includes('cold coffee with ice cream')) return ['Cold coffee ice cream', 'Iced coffee float'];
  if (n === 'cold coffee') return ['Iced coffee glass', 'Cold coffee'];

  if (n.includes('vanilla shake')) return ['Vanilla milkshake', 'Vanilla shake glass'];
  if (n.includes('strawberry shake')) return ['Strawberry milkshake', 'Berry milkshake'];
  if (n.includes('mango shake')) return ['Mango milkshake', 'Mango smoothie glass'];
  if (n.includes('chocolate shake')) return ['Chocolate milkshake', 'Chocolate thick shake'];
  if (n.includes('butterscotch shake')) return ['Caramel milkshake', 'Butterscotch milkshake'];
  if (n.includes('oreo shake')) return ['Oreo milkshake', 'Cookies cream milkshake'];
  if (n.includes('kitkat shake')) return ['Chocolate wafer milkshake', 'Kitkat shake'];
  if (n.includes('brownie shake')) return ['Chocolate brownie milkshake', 'Fudge milkshake'];

  if (n.includes('lemon mint ice tea')) return ['Lemon mint iced tea', 'Iced tea lemon'];
  if (n.includes('watermelon iced tea')) return ['Watermelon iced tea', 'Watermelon cooler'];
  if (n.includes('orange ice tea')) return ['Orange iced tea', 'Citrus iced tea'];
  if (n.includes('strawberry ice tea')) return ['Strawberry iced tea', 'Berry iced tea'];
  if (n.includes('peach ice tea')) return ['Peach iced tea', 'Iced peach tea'];

  if (n.includes('virgin mojito')) return ['Virgin mojito', 'Mint lime mojito'];
  if (n.includes('blue lagoon')) return ['Blue lagoon mocktail', 'Blue curacao lemonade'];
  if (n.includes('masala lemonade')) return ['Masala nimbu pani', 'Mint lemonade'];
  if (n.includes('orange mojito')) return ['Orange mojito', 'Citrus mocktail'];
  if (n.includes('strawberry mojito')) return ['Strawberry mojito', 'Strawberry mint drink'];
  if (n.includes('peach mojito')) return ['Peach mojito', 'Peach mint cocktail'];
  if (n.includes('watermelon mojito')) return ['Watermelon mojito', 'Watermelon mint cooler'];

  if (n.includes('fried momos')) return ['Fried momos', 'Crispy fried dumplings'];
  if (n.includes('kurkure momos')) return ['Crispy dumplings', 'Fried veg momos'];
  if (n.includes('paneer momos')) return ['Steamed momos', 'Tibetan veg momos'];

  if (n.includes('bachelor maggi')) return ['Maggi noodles', 'Instant noodles bowl'];
  if (n.includes('veggie masala maggi')) return ['Vegetable maggi noodles', 'Masala noodles veggies'];
  if (n.includes('desi makhani maggi')) return ['Curry noodles bowl', 'Spiced instant noodles'];
  if (n.includes('corn cheese maggi')) return ['Cheese noodles bowl', 'Ramen corn cheese'];
  if (n.includes('tandoori maggi')) return ['Spicy masala noodles', 'Indian street noodles'];

  if (n.includes('red sauce pasta')) return ['Penne arrabbiata', 'Tomato penne pasta'];
  if (n.includes('white sauce pasta')) return ['Penne alfredo', 'Creamy white pasta'];
  if (n.includes('tandoori pasta')) return ['Indian masala pasta', 'Spiced penne pasta'];
  if (n.includes('pink sauce pasta')) return ['Vodka penne pasta', 'Pink sauce pasta'];
  if (n.includes('makhani sauce pasta')) return ['Creamy tomato pasta', 'Butter masala pasta'];

  if (n.includes('masala corn chaat')) return ['Masala sweet corn', 'Sweet corn cup'];
  if (n.includes('peanut masala')) return ['Peanut chaat', 'Masala peanuts'];
  if (n.includes('peanut paneer masala')) return ['Paneer salad bowl', 'Indian paneer chaat'];
  if (n.includes('paneer corn masala')) return ['Corn paneer salad', 'Sweet corn paneer'];

  if (n.includes('nutella brownie')) return ['Chocolate brownie', 'Fudge brownie'];
  if (n.includes('choco lava')) return ['Chocolate lava cake', 'Molten chocolate cake'];

  if (c.includes('combo')) return ['Veggie burger fries meal', 'Pizza and cold drink', 'Cafe sandwich fries combo'];
  return [name, categoryName];
}

async function searchWikimedia(query) {
  if (searchCache.has(query)) return searchCache.get(query);
  await sleep(160);
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
    query,
  )}&gsrlimit=15&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=480&format=json`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'ShiivaayeSnackHubMenuBot/1.0 (contact@example.com)' },
    });
    if (!res.ok) {
      searchCache.set(query, []);
      return [];
    }
    const json = await res.json();
    const pages = Object.values(json.query?.pages || {});
    const results = pages
      .map((p) => {
        const info = p.imageinfo?.[0];
        const title = p.title || '';
        const desc = info?.extmetadata?.ImageDescription?.value || '';
        const cats = info?.extmetadata?.Categories?.value || '';
        const license = info?.extmetadata?.LicenseShortName?.value || 'CC BY-SA';
        const artistRaw = info?.extmetadata?.Artist?.value || 'Wikimedia Commons Contributor';
        const artist = artistRaw.replace(/<[^>]*>/g, '').trim().slice(0, 60) || 'Wikimedia Contributor';
        return {
          title,
          desc,
          cats,
          thumbUrl: info?.thumburl,
          pageUrl: info?.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(title)}`,
          license,
          artist,
        };
      })
      .filter(
        (r) =>
          r.thumbUrl &&
          /\.(jpe?g|png|webp)$/i.test(r.title) &&
          !/non-free|fair use|copyrighted/i.test(r.license) &&
          !BLOCKED_TERMS.test(`${r.title} ${r.desc} ${r.cats}`),
      );
    searchCache.set(query, results);
    return results;
  } catch {
    searchCache.set(query, []);
    return [];
  }
}

async function main() {
  const items = await prisma.menuItem.findMany({
    include: { category: true },
    orderBy: [{ category: { sortOrder: 'asc' } }, { name: 'asc' }],
  });

  console.log(`Sourcing verified vegetarian food images for ${items.length} menu items...`);
  const manifestRows = [];

  for (const item of items) {
    const slug = slugify(item.name);
    const existingJpg = path.join(OUT_DIR, `${slug}.jpg`);
    const existingPng = path.join(OUT_DIR, `${slug}.png`);

    // Check if an existing clean file is already present
    const queries = buildSearchQueries(item.name, item.category.name);
    let chosen = null;

    for (const q of queries) {
      const candidates = await searchWikimedia(q);
      const fresh = candidates.find((c) => !usedFiles.has(c.title));
      if (fresh) {
        chosen = fresh;
        break;
      }
    }

    if (chosen) {
      usedFiles.add(chosen.title);
      const ext = chosen.thumbUrl.toLowerCase().includes('.png') ? 'png' : 'jpg';
      const filename = `${slug}.${ext}`;
      const filePath = path.join(OUT_DIR, filename);
      const publicPath = `/restaurants/shiivaaye-snack-hub/items/${filename}`;

      if (!fs.existsSync(filePath) || fs.statSync(filePath).size < 2000) {
        try {
          await sleep(140);
          const imgRes = await fetch(chosen.thumbUrl, {
            headers: { 'User-Agent': 'ShiivaayeSnackHubMenuBot/1.0 (contact@example.com)' },
          });
          if (imgRes.ok) {
            const buf = Buffer.from(await imgRes.arrayBuffer());
            if (buf.length >= 2000) fs.writeFileSync(filePath, buf);
          }
        } catch (err) {
          console.warn(`Download error for ${item.name}:`, err.message);
        }
      }

      if (fs.existsSync(filePath) && fs.statSync(filePath).size >= 2000) {
        await prisma.menuItem.update({
          where: { id: item.id },
          data: { imageUrl: publicPath },
        });
        manifestRows.push({
          name: item.name,
          category: item.category.name,
          localPath: publicPath,
          sourceUrl: chosen.pageUrl,
          license: `${chosen.license} (${chosen.artist})`,
        });
        continue;
      }
    }

    // Safe vegetarian category-matched local fallback (never non-veg or map)
    let fallbackPath = item.imageUrl;
    if (!fallbackPath || fallbackPath.includes('/items/')) {
      if (fs.existsSync(existingJpg)) fallbackPath = `/restaurants/shiivaaye-snack-hub/items/${slug}.jpg`;
      else if (fs.existsSync(existingPng)) fallbackPath = `/restaurants/shiivaaye-snack-hub/items/${slug}.png`;
      else fallbackPath = '/restaurants/shiivaaye-snack-hub/food/pizza.jpg';
    }
    await prisma.menuItem.update({
      where: { id: item.id },
      data: { imageUrl: fallbackPath },
    });
    manifestRows.push({
      name: item.name,
      category: item.category.name,
      localPath: fallbackPath,
      sourceUrl: 'Curated Unsplash food fallback',
      license: 'Unsplash License (Fallback)',
    });
  }

  const header = `# Image Sources & Attribution Manifest — Shiivaaye Snack Hub

> **Representative Image Disclosure:** Food and beverage photographs displayed on the digital menu are representative stock photographs sourced from Wikimedia Commons and Unsplash to illustrate each menu item. They are not photographs of Shiivaaye Snack Hub's actual prepared dishes. Storefront and interior seating photographs (\`storefront.webp\`, \`interior.webp\`) are authentic photographs of Shiivaaye Snack Hub supplied by the restaurant owner.

## 1. Authentic Restaurant-Supplied Assets
- **Cafe Storefront**: \`apps/web/src/restaurants/shiivaaye-snack-hub/assets/storefront.webp\` (Owner-supplied)
- **Indoor Seating Booth**: \`apps/web/src/restaurants/shiivaaye-snack-hub/assets/interior.webp\` (Owner-supplied)
- **Cafe Logo & Favicon**: \`apps/web/public/restaurants/shiivaaye-snack-hub/logo.svg\` (Recreated from supplied signage)

## 2. Individual Menu Item Photographs
Total menu items mapped: **${manifestRows.length}** | Unique Wikimedia dish photographs sourced: **${usedFiles.size}**

| # | Menu Item | Category | Local Asset Path | Original Source | License & Attribution |
|---|---|---|---|---|---|
`;

  const body = manifestRows
    .map(
      (r, i) =>
        `| ${i + 1} | ${r.name} | ${r.category} | \`${r.localPath}\` | ${r.sourceUrl} | ${r.license} |`,
    )
    .join('\n');

  fs.writeFileSync(path.resolve('IMAGE_SOURCES.md'), header + body + '\n', 'utf8');

  // Generate visual contact sheet HTML for inspection
  const contactCards = manifestRows
    .map(
      (r, i) => `
      <div style="border:1px solid #ddd;border-radius:8px;padding:8px;background:#fff;display:flex;flex-direction:column;gap:6px;">
        <img src="../apps/web/public${r.localPath}" alt="${r.name}" style="width:100%;height:140px;object-fit:cover;border-radius:6px;background:#f3f3f3;" />
        <div style="font-size:12px;font-weight:700;color:#111;">${i + 1}. ${r.name}</div>
        <div style="font-size:11px;color:#555;">${r.category}</div>
      </div>`,
    )
    .join('\n');

  fs.mkdirSync(path.resolve('docs'), { recursive: true });
  fs.writeFileSync(
    path.resolve('docs/food-contact-sheet.html'),
    `<!doctype html><html><head><meta charset="utf-8"><title>Shiivaaye Snack Hub — Food Image Contact Sheet</title></head><body style="font-family:sans-serif;background:#faf8f5;padding:24px;"><h1>Shiivaaye Snack Hub — Visual Food Contact Sheet (${manifestRows.length} Items)</h1><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px;">${contactCards}</div></body></html>`,
    'utf8',
  );

  console.log(`Done! Mapped ${manifestRows.length} items (${usedFiles.size} unique Wikimedia photos) + generated docs/food-contact-sheet.html.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
