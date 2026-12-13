# DineFlow — PRD Traceability Matrix

| PRD Requirement | Priority | Implementation |
|---|---|---|
| **FR-01** QR Menu (opaque token, safe error) | P0 | `QRToken` model, `GET /api/sessions/qr/:token`, `apps/web/src/pages/customer/QrLandingPage.tsx` |
| **FR-02** Menu (categories, images, dietary, modifiers, availability) | P0 | `MenuCategory`, `MenuItem`, `Modifier`, `GET/POST/PATCH /api/menu`, `MenuPage.tsx` |
| **FR-03** Cart & Checkout (notes, server-side prices, idempotency) | P0 | `POST /api/orders` with `idempotencyKey` + server price lookup, `CartDrawer.tsx` |
| **FR-04** Kitchen Display (table, items, notes, elapsed time, accept/reject/prep) | P0 | `PATCH /api/orders/:id/status`, `PATCH /api/orders/:id/items/:itemId`, `KitchenDashboard.tsx` |
| **FR-05** Live Tracking (Socket.IO + reconnect sync) | P0 | `apps/api/src/lib/socket.ts`, `useSocketSync.ts`, `OrderTracker.tsx` |
| **FR-06** Waiter Dashboard (ready tickets, table assignments, served, assisted orders) | P0 | `WaiterDashboard.tsx`, `POST /api/orders` (staff assisted mode) |
| **FR-07** Billing (aggregate orders, taxes, discounts, lock amount) | P0 | `apps/api/src/services/billing.service.ts`, `POST /api/bills/session/:id/finalise` |
| **FR-08** Payments (UPI/card gateway + cash + retry without duplicate) | P0 | `POST /api/payments`, `POST /api/webhooks/payment`, `CashierDashboard.tsx` |
| **FR-09** Receipts (unique ref, itemised, printable/downloadable) | P0 | `Receipt` model, `GET /api/bills/:id/receipt`, `ReceiptView.tsx` + Electron print |
| **FR-10** Owner Dashboard (live tables, queue, menu editor, staff, sales, CSV export) | P0 | `OwnerDashboard.tsx`, `GET /api/outlets/:id/analytics`, `GET /api/outlets/:id/export.csv` |
| **FR-11** Feedback (rating & comments per session) | P0 | `POST /api/feedback`, `FeedbackModal.tsx` |
| **FR-12** Service Requests & Stock Alerts | P1 | `ServiceRequest` model, `POST/PATCH /api/sessions/:id/service-requests`, low-stock/86 toggle |
| **Super Admin** Tenant & Subscription Management | Core | `apps/api/src/routes/admin.routes.ts`, `SuperAdminDashboard.tsx` |
| **Windows .exe** Desktop Management App | Core | `apps/desktop` (Electron + electron-builder NSIS & portable `.exe`) |
