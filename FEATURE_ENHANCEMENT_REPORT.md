# Feature Enhancement Report — Shiivaaye Snack Hub

## 1. Food Image Audit & Correction
- **Issues Corrected**: Removed non-food and mismatched Wikimedia files identified in the previous audit (`peri-peri-fries.jpg` yacht painting, `mexican-crunchy-wrap.png` and `shiivaaye-special-wrap.png` climate maps, `veg-grilled-sandwich-2-ginger-tea-regular-fries-m.jpg` non-veg sandwich, `masala-corn-chaat.jpg` thali, and `cheese-masala-wrap.jpg`).
- **Strict Vegetarian & Food-Only Sourcing**: Updated `apps/api/prisma/source-individual-images.mjs` with a blocklist (`beef`, `pork`, `bacon`, `ham`, `chicken`, `meat`, `fish`, `map`, `koppen`, `jurassic`, `yacht`, `ship`, `portrait`, `thali`, `logo`, `diagram`) and item-specific queries. Sourced **44 unique Wikimedia Commons vegetarian dish photos** under `apps/web/public/restaurants/shiivaaye-snack-hub/items/` plus **23 locally hosted Unsplash category/dish photos** under `food/`.
- **Visual Contact Sheet & Manifest**: Generated `docs/food-contact-sheet.html` displaying all 96 menu items alongside their assigned local images, and updated `IMAGE_SOURCES.md` with licenses, attributions, and representative-image disclosure.

## 2. Call Waiter Upgrade
- Replaced all customer-facing `"Call server"` terminology with `"Call Waiter"` in `CustomerQrPage.tsx` (button label, `aria-label`, `title`, and confirmation toast `"Waiter notified. Someone will assist you shortly."`).
- Added 60-second backend cooldown / duplicate prevention in `POST /api/sessions/:id/service-requests` (`session.routes.ts`).
- Button reflects live state (`Call Waiter` → `Waiter notified` → `Waiter on the way`) and disables repeat clicks while a request is open or acknowledged.

## 3. Editorial Split-Screen `/login` Redesign
- Redesigned `apps/web/src/pages/staff/StaffLoginPage.tsx` with an editorial split-screen layout:
  - Left panel: Shiivaaye Snack Hub logo, Mansarovar Jaipur storefront photo, location, and hours.
  - Right panel: Clean login form with password show/hide toggle (`Eye` / `EyeOff`), inline validation/error alerts, loading state (`Signing in…`), and `"Back to Restaurant Website"` link to `/`.
  - Removed all exposed demo credentials from the public `/login` screen.

## 4. Real-Time Role-Based Notification System
- **Database Model**: Added `Notification` model in `apps/api/prisma/schema.prisma` (`targetRole`, `sessionId`, `category`, `severity`, `title`, `message`, `orderId`, `tableCode`, `actionTab`, `isRead`, `dedupeKey`).
- **Backend Service & Routes**: Created `apps/api/src/services/notification.service.ts` and `apps/api/src/routes/notification.routes.ts` (`GET /api/notifications`, `GET /api/notifications/session/:sessionId`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`), plus role-scoped Socket.IO rooms (`role:<outletId>:<role>`) in `apps/api/src/lib/socket.ts`.

| Event | Trigger | Recipients |
|---|---|---|
| 1. New order placed | `POST /api/orders` | `CHEF`, `CASHIER`, `OWNER`, `CUSTOMER` |
| 2. Order accepted | `PATCH /api/orders/:id/status` (`ACCEPTED`) | `CUSTOMER` |
| 3. Preparation started | `PATCH /api/orders/:id/status` (`PREPARING`) | `CUSTOMER` |
| 4. Food ready (item or order) | `PATCH /api/orders/:id/status` / `items/:itemId` (`READY`) | `WAITER`, `OWNER`, `CUSTOMER` |
| 5. Food served | `PATCH /api/orders/:id/status` (`SERVED`) | `CUSTOMER`, `CASHIER`, `OWNER` |
| 6. Call Waiter | `POST /api/sessions/:id/service-requests` (`CALL_WAITER`) | `WAITER`, `OWNER` |
| 7. Bill requested | `POST /api/sessions/:id/service-requests` (`REQUEST_BILL`) | `CASHIER`, `WAITER`, `OWNER` |
| 8. Payment completed | Cash verification / HMAC webhook (`PAID`) | `CUSTOMER`, `CASHIER`, `OWNER` |
| 9. Payment failed | Payment webhook (`FAILED`/`EXPIRED`) | `CUSTOMER`, `CASHIER`, `OWNER` |
| 10. Order cancelled/rejected | `PATCH /api/orders/:id/status` (`CANCELLED`/`REJECTED`) | `CUSTOMER`, `CHEF`, `WAITER`, `CASHIER`, `OWNER` |

- **Frontend UI & Sound**: Created `apps/web/src/components/NotificationCenter.tsx` (bell badge, dropdown panel, mark read / mark all read, relative timestamps, clickable tab navigation, live toasts, optional desktop permission button) and `apps/web/src/lib/sound.ts` (Web Audio API chimes with mute toggle). Wired `notification.new` listener into `CustomerQrPage.tsx` (active even during `WaitingGames`).

## 5. Advanced Analytics Dashboard (`AnalyticsDashboard.tsx`)
- Upgraded `GET /api/outlets/:outletId/analytics` in `apps/api/src/routes/outlet.routes.ts` with `Asia/Kolkata` (`IST`) date filtering (`today`, `yesterday`, `7d`, `30d`, `month`, `custom`).
- **Calculations**:
  - `grossSales`: sum of non-cancelled/non-rejected order item totals.
  - `collectedRevenue`: sum of verified `PAID` payments; `netRevenue`: `collectedRevenue - refundedAmount`.
  - `avgPrepTimeMin`: mean duration from `acceptedAt` to `readyAt` where both timestamps exist (`null` if none).
- **Visualizations**: Responsive SVG Revenue Trend Line Chart, Order Volume Bar Chart, Best-Selling Items Horizontal Bars, Revenue by Category, Payment Method Donut Chart, Order Status Donut Chart, Peak Business Hours Bar Chart, Table Performance Table, Kitchen Performance KPI, and Customer Feedback Rating Distribution — all with clean zero-data empty states.

## 6. Verification & Build Results
- **Automated Tests (`npm.cmd run test`)**: **8/8** tests passed in `apps/api/tests/api.test.ts` (including Call Waiter 60s deduplication, persisted Waiter notifications, cross-session customer notification `403` isolation, and IST analytics endpoint).
- **Post-Test Cleanup**: Ran `reset-operational-data.ts` after tests so all operational counters remain at `0` (`orders: 0`, `bills: 0`, `payments: 0`, `receipts: 0`, `sessions: 0`, `notifications: 0`).
- **Production Builds (`npm.cmd run build`)**: `@dineflow/api` (`tsc`) and `@dineflow/web` (`tsc -b && vite build`) succeeded with exit code `0` (`index-BYrCa-EY.js`: `270.85 kB` / `86.07 kB` gzip; `StaffLoginPage`: `7.41 kB`; `StaffWorkspace`: `61.65 kB`; `CustomerQrPage`: `39.49 kB`).
- **Browser Verification Note**: Automated browser control remains paused following the earlier user tab takeover on `http://localhost:5173`. Run `npm.cmd run dev` to inspect the live UI and `docs/food-contact-sheet.html`.
