# Independent Client Project Setup Guide

This codebase is structured as a reusable foundation for **independent, single-client restaurant and hotel management deployments**. Each client receives an isolated repository copy, database, secrets, branding, and domain.

> **Security Rule:** Never copy an existing client's `dev.db`, PostgreSQL dump, `.env` secrets, customer records, transaction history, or staff password hashes into a new client's project.

---

## 1. Clone & Initialize a Clean Client Project
1. Copy the repository into a new client directory (excluding `apps/api/prisma/dev.db`, `apps/api/prisma/backups/`, `apps/api/.env`, and `node_modules/`).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Generate fresh secrets in `apps/api/.env` (use unique 32+ character random values per client):
   - `JWT_SECRET`
   - `WEBHOOK_SECRET`
   - `DATABASE_URL` (SQLite for local demo, PostgreSQL via `docker-compose.yml` for production)
   - Live payment gateway keys (e.g., Razorpay key/secret) when ready for production.

---

## 2. Configure Client Branding & Storefront
1. Create `apps/web/src/restaurants/<client-slug>/`:
   - `config/restaurant.config.ts` — Set `name`, `slug`, `tagline`, `address`, `phone`, `hours`, `logoUrl`, `theme`, and `imageDisclosure`.
   - `theme/tokens.css` — Define CSS custom properties (`--rest-primary`, `--rest-accent`, `--rest-surface`, `--rest-ink`).
   - `assets/` — Add client-supplied storefront/interior photos and `logo.svg`.
   - `pages/` — Customize `<Client>StorefrontPage.tsx` and `<Client>QrPage.tsx`.
2. Register `<client-slug>` in `apps/web/src/restaurants/registry.ts` and update the root `/` route in `apps/web/src/App.tsx` to render `<Client>StorefrontPage`.
3. Update `apps/web/index.html` `<title>` and `<link rel="icon">` to the client's name and logo.
4. Update `apps/desktop/electron/main.cjs` window title for the client's Windows `.exe` operations console.

---

## 3. Seed Client Database
1. Create a client-specific seed script in `apps/api/prisma/seed-<client>.ts` containing:
   - `Tenant` & `Outlet` (GST number, tax rate, service charge, currency)
   - Initial `User` accounts (`OWNER`, `MANAGER`, `CHEF`, `WAITER`, `CASHIER`) with strong unique passwords
   - `Table` & `QRToken` records
   - `MenuCategory`, `MenuItem`, and `Modifier` records with local `public/restaurants/<client-slug>/items/*.webp` images
2. Push schema and run the seed:
   ```bash
   npm --workspace=apps/api run db:push
   npx tsx apps/api/prisma/seed-<client>.ts
   ```

---

## 4. Verify & Deploy
1. Run `npm run test` and `npm run build` to verify API security, routing, and frontend bundles.
2. Package the Windows `.exe` operations console (optional): `npm run build:desktop`.
3. Deploy API + Web to the client's dedicated domain/hosting with TLS enabled.
