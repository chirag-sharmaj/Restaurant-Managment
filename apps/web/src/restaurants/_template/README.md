# Onboarding a New Restaurant Website

To add a new independently branded restaurant without affecting existing tenants:

1. Create `apps/web/src/restaurants/<slug>/` with:
   - `config/restaurant.config.ts` (brand name, address, phone, theme tokens, disclosures)
   - `theme/tokens.css` (restaurant-specific CSS custom properties)
   - `assets/` (logo, real storefront/interior photos, and sourced dish photography)
   - `pages/` (custom Storefront and/or QR Ordering pages)
2. Register the `<slug>` in `apps/web/src/restaurants/registry.ts` using `React.lazy(...)` so its bundle is code-split and never loaded by other restaurants.
3. Seed the tenant, outlet, tables, QR tokens, and menu in `apps/api/prisma/`.
