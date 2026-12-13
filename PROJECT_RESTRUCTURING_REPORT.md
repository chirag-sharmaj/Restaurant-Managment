# Project Restructuring Report — Shiivaaye Snack Hub

## 1. Architecture Transition
- **Previous**: Multi-tenant SaaS platform with centralized Super Admin portal, multi-restaurant onboarding, and staff login at `/`.
- **Updated**: Independent, single-client restaurant application exclusively dedicated to **Shiivaaye Snack Hub** (Mansarovar, Jaipur), opening directly to the customer-facing restaurant storefront at `/` while moving staff & owner authentication to `/login`.

## 2. Removed Super Admin & Multi-Restaurant Dependencies
- **Deleted Backend Route**: `apps/api/src/routes/admin.routes.ts` and removed `/api/admin` mount from `apps/api/src/app.ts`.
- **Deleted Frontend Portal**: `apps/web/src/pages/admin/SuperAdminView.tsx` and removed `PLATFORM_ADMIN` / `SUPER_ADMIN` navigation from `StaffWorkspace.tsx` and `StaffLoginPage.tsx`.
- **Removed Role**: Removed `PLATFORM_ADMIN` from `StaffRole` in `apps/api/src/middleware/auth.ts` and `requireRole(...)` across `outlet.routes.ts`, `menu.routes.ts`, `session.routes.ts`, `order.routes.ts`, and `billing.routes.ts`. `auth.routes.ts` explicitly rejects `PLATFORM_ADMIN` logins (`401`).
- **Removed Demo Tenants**: Removed `xyz-restro`, `saffron-ember`, `brew-crumb`, and `admin@dineflow.io` from `dev.db` during the controlled reset.

## 3. Homepage & Authentication Routing (`apps/web/src/App.tsx`)
- `/` → `ShiivaayeStorefrontPage` (no authentication required; Electron desktop mode opens to `LoginRoute`).
- `/r/shiivaaye-snack-hub` (and `/r/shivaaye-snack-hub`) → `ShiivaayeStorefrontPage` (backward-compatible).
- `/r/:slug/q/:token` & `/q/:token` → QR-based table ordering.
- `/login` → `StaffLoginPage` (redirects to `/dashboard` on login or if already authenticated).
- `/dashboard`, `/staff`, `/owner`, `/kitchen`, `/waiter`, `/cashier` → Protected `StaffWorkspace` (unauthenticated access redirects to `/login`; logout redirects to `/login`).

## 4. Database Backup & Operational Data Reset
- **Recoverable Backup Created**: `apps/api/prisma/backups/dev.db.20261211-130303.bak` (`454,656` bytes).
- **Reset Script**: `apps/api/prisma/reset-operational-data.ts` executed in a Prisma transaction (`$transaction`).

| Table | Before Initial Reset | Final State (After Test Cleanup) |
|---|---|---|
| `Tenant` | 4 | **1** (Shiivaaye Snack Hub) |
| `Outlet` | 4 | **1** (Mansarovar, Jaipur) |
| `User` | 18 | **4** (Owner, Chef, Waiter, Cashier — passwords preserved) |
| `Table` / `QRToken` | 20 / 20 | **6 / 6** (`AVAILABLE`) |
| `MenuCategory` / `MenuItem` | 29 / 113 | **20 / 96** (preserved) |
| `DiningSession` | 18 | **0** |
| `Order` / `OrderItem` | 19 / 27 | **0 / 0** |
| `Bill` / `Payment` / `Receipt` | 18 / 14 / 14 | **0 / 0 / 0** |
| `ServiceRequest` / `Feedback` / `AuditEvent` | 8 / 0 / 70 | **0 / 0 / 0** |

## 5. Food Image Improvements
- Replaced generic shared placeholders with **35 unique Wikimedia Commons dish photographs** downloaded locally under `apps/web/public/restaurants/shiivaaye-snack-hub/items/` and **23 locally hosted category-matched Unsplash food images** under `apps/web/public/restaurants/shiivaaye-snack-hub/food/` (58 distinct local food photos total, zero broken links). Full mapping, licenses, and representative-image disclosure are documented in [IMAGE_SOURCES.md](file:///g:/DineFlow/IMAGE_SOURCES.md).

## 6. Verification Results
- **Automated Tests (`npm.cmd run test`)**: **7/7** tests passed in `apps/api/tests/api.test.ts` (health, Super Admin `404`/`401` removal check, Shiivaaye storefront & slug/QR mismatch guard, unauthenticated `401` guard, idempotent order creation, post-acceptance cancellation `403` for chef, HMAC-SHA256 webhook verification & receipt generation).
- **Post-Test Cleanup**: Re-ran `reset-operational-data.ts` after tests so all operational counters remain at `0`.
- **Production Builds (`npm.cmd run build`)**: `@dineflow/api` (`tsc`) and `@dineflow/web` (`tsc -b && vite build`) succeeded with exit code `0` (`index-D4AE0nNe.js`: `270.78 kB` / `86.03 kB` gzip; `ShiivaayeStorefrontPage`: `9.55 kB`; `StaffWorkspace`: `38.52 kB`).
- **Remaining Limitation**: Live browser screenshots of the updated `/` homepage and `/login` route were not captured in this pass due to the earlier user browser takeover on `http://localhost:5173`.
