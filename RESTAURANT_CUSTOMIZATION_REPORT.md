# Restaurant Customization & Architecture Report — Shiivaaye Snack Hub

## 1. Restaurant Information (Verified Against Supplied Assets)
- **Display Name**: **Shiivaaye Snack Hub** *(verified against storefront 3D signage `SHIIVAAYE SNACK HUB`, circular emblem, Google Business listing `Shiivaaye Snack hub | Cafe Mansarovar , Jaipur`, and printed menu footer)*
- **Tagline**: `One Bite Endless Craving`
- **Business Type**: Cafe and Fast Food Restaurant
- **Outlet & Location**: Mansarovar, Jaipur, Rajasthan
- **Address**: `122/1(c), Vijay Path, Madhyam Marg, Choraha, Mansarovar, Jaipur, Rajasthan 302020`
- **Contact Number**: `+91 70233 93356`
- **Hours**: `Open · Closes 11 PM`
- **Celebrations Space**: `Space For Celebrations — ₹499 Per Hour`
- **Routes**:
  - Storefront: `/r/shiivaaye-snack-hub` (alias `/r/shivaaye-snack-hub`)
  - Table QR Ordering: `/r/shiivaaye-snack-hub/q/qr-shiivaaye-t01` .. `qr-shiivaaye-t06`

## 2. Branding Assets & Theme Tokens
- **Palette**: Deep Cafe Teal (`#1F6E6A`), Soft Mint (`#E6F2F1`), Crimson Brick (`#B8332A`), Warm Amber (`#E07A38`), Warm Cream (`#FAF8F5`), Charcoal Stone (`#1F2421`).
- **Assets**:
  - `apps/web/src/restaurants/shiivaaye-snack-hub/assets/storefront.webp`
  - `apps/web/src/restaurants/shiivaaye-snack-hub/assets/interior.webp`
  - `apps/web/public/restaurants/shiivaaye-snack-hub/logo.svg`
  - `apps/web/public/restaurants/shiivaaye-snack-hub/food/*.jpg` (23 local food/beverage images)

## 3. Menu Imported (`apps/api/prisma/seed-shiivaaye.ts`)
Imported **20 categories** and **94 real vegetarian menu items** with exact INR pricing, size variants (`Medium` / `Large` on French Fries), and add-ons (`Extra Topping +₹20`, `Extra Cheese +₹30`, `Extra Paneer Cubes +₹30` on Pizzas; `Extra Cheese Slice +₹20` on Burgers & Sandwiches).

**Items Flagged for Manual Review (Spelling Variations on Printed Menu):**
- Printed as `ALLO TIKKI WRAP` and `ALLO TIKKI BURGER` -> imported cleanly as `Aloo Tikki Wrap` (₹89) and `Aloo Tikki Burger` (₹55).
- Printed as `NUTRELA BROWNIE` -> imported as `Nutella Brownie` (₹89) with note `"Printed on menu as \"Nutrela Brownie\""`.

## 4. Independent Restaurant Frontend Architecture
- `apps/web/src/restaurants/registry.ts` — Lazy-loads per-restaurant modules (`ShiivaayeStorefrontPage`, `ShiivaayeQrPage`) by slug so Shiivaaye's custom assets/pages never bloat other tenants' bundles, while falling back to shared configurable pages for other tenants.
- `apps/web/src/restaurants/shiivaaye-snack-hub/` — Independent `config/`, `theme/`, `assets/`, and `pages/`.
- `apps/web/src/restaurants/_template/README.md` — Onboarding guide for future restaurants.

## 5. Platform Rebranding & Legacy Identifiers
- Centralized neutral platform branding in `apps/web/src/shared/config/platform.ts` (`Restaurant Management Platform`), updated `index.html`, `apps/desktop/electron/main.cjs`, `StaffLoginPage.tsx`, and `auth.routes.ts`.
- Suspended outdated `xyz-restro` demo tenant in `dev.db` without deleting any existing data.
- **Legacy Internal Identifiers Preserved (Safe Future Rename Candidates)**:
  - Workspace package names `@dineflow/api`, `@dineflow/web`, `@dineflow/desktop`
  - `apps/api/src/index.ts` health service string `'dineflow-api'`
  - Admin seed email `admin@dineflow.io` and Electron `appId: "io.dineflow.desktop"`
  - `design-system/dineflow-hospitality/` folder name

## 6. Critical Cart Quantity Control Bug — Root Cause & Resolution
- **Root Cause**: `CustomerQrPage.tsx` previously gated the `[−] [qty] [+]` stepper behind `qtyInCart > 0 && item.modifiers.length === 0`. For any item with modifiers (e.g., all Pizzas, Burgers, Sandwiches, and Fries), adding the item kept rendering `+ Add (1)` instead of `[−] [1] [+]`. Additionally, cart state was local `useState` without restaurant/session scoping.
- **Resolution**: Implemented `apps/web/src/shared/cart/useCartStore.ts` scoped by `${tenantSlug}:${sessionId}` in `localStorage`. Every menu item now transitions immediately from `ADD` to `[−] [qty] [+]` on first addition (with `+ Option` for additional customizations when modifiers exist), synchronizes across categories/search/cart drawer, prevents negative quantities, isolates carts per restaurant & table session, and clears on order submission.

## 7. Files Modified / Created
- `apps/web/src/shared/config/platform.ts`
- `apps/web/src/shared/cart/useCartStore.ts`
- `apps/web/src/restaurants/registry.ts`, `_template/README.md`
- `apps/web/src/restaurants/shiivaaye-snack-hub/` (`config/`, `theme/`, `assets/`, `pages/`)
- `apps/web/src/App.tsx`, `CustomerQrPage.tsx`, `StaffLoginPage.tsx`, `StaffWorkspace.tsx`, `KitchenView.tsx`, `WaiterView.tsx`, `CashierView.tsx`, `OwnerView.tsx`, `SuperAdminView.tsx`
- `apps/api/prisma/seed-shiivaaye.ts`, `apps/api/src/routes/auth.routes.ts`, `apps/api/tests/api.test.ts`

## 8. Functional Testing Results
- `npm.cmd run test`: **6/6** backend integration & security tests passed (`vitest run`).
- `npm.cmd run build`: `@dineflow/api` (`tsc`) and `@dineflow/web` (`tsc -b && vite build`) succeeded with exit code 0 and zero warnings.
