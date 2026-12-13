# DineFlow — Technical Architecture & Design Decisions

## 1. System Overview
DineFlow is a multi-tenant SaaS platform connecting dine-in customers (via mobile browser QR ordering) and restaurant staff/owners/platform admins (via web console and Windows `.exe` Electron desktop app) over HTTPS REST APIs and Socket.IO real-time channels.

## 2. Technology Stack (Open-Source & Cost-Minimized)
- **Backend API (`apps/api`)**: Node.js + TypeScript + Express + Socket.IO + Zod validation + Helmet + Rate Limiting.
- **Database & ORM**: Prisma ORM. Configured with SQLite (`file:./dev.db`) for zero-config local development and automated testing, with full PostgreSQL compatibility (`docker-compose.yml` provided for production deployment).
- **Customer & Staff Web (`apps/web`)**: React 19 + TypeScript + Vite + Tailwind CSS + Lucide Icons + Socket.IO Client.
- **Windows Desktop App (`apps/desktop`)**: Electron + electron-builder packaging the Staff & Management Console as a Windows `.exe` (NSIS installer & portable executable), with native receipt printing support.
- **Payment Integration**: Hosted Indian UPI/Card checkout simulator + signed HMAC-SHA256 webhook verification (`POST /api/webhooks/payment`) + server-side reconciliation + counter cash verification.

## 3. Multi-Tenancy & Security Architecture
- **Tenant & Outlet Isolation**: Every tenant-owned record (`Outlet`, `User`, `Table`, `QRToken`, `DiningSession`, `MenuCategory`, `MenuItem`, `Order`, `Bill`, `Payment`, `Receipt`, `Feedback`, `AuditEvent`, `Subscription`) carries `tenantId` (and `outletId` where applicable).
- **Server-Side Authorization**:
  - Staff & Admin endpoints require a signed JWT (`Authorization: Bearer <token>`) containing `userId`, `role`, `tenantId`, and `outletId`.
  - Middleware enforces role-based access control (RBAC) and cross-tenant isolation (`req.user.tenantId === resource.tenantId`), returning `403` / `404` on cross-tenant access attempts.
  - Customer endpoints use a scoped Dining Session token (`x-session-token` or query/body `sessionToken`) bound to a single `DiningSession`, `outletId`, and `tenantId`. Closed/paid sessions immediately reject new order submissions.
  - Customer mobile numbers are masked in shared session views so other diners at the same table cannot see them.
- **Audit Trail**: All privileged actions (cancellations after acceptance, item rejections, refunds, voids, discounts, cash verifications, super-admin tenant/plan changes) write immutable `AuditEvent` records.

## 4. State Machines & Operational Rules
- **Order Lifecycle**: `SUBMITTED -> ACCEPTED -> PREPARING -> READY -> SERVED` (plus `REJECTED` / `CANCELLED` with mandatory reason and timestamp).
  - Individual `OrderItem` rows track their own `status`; parent `Order.status` is automatically derived from item states.
  - Menu price changes only affect new orders; `OrderItem.unitPrice` snapshots the authoritative server-side price at submission.
  - Idempotency key (`Idempotency-Key` header or `idempotencyKey` field) prevents duplicate order creation on double-tap or network retry.
- **Billing & Payment Lifecycle**: `OPEN -> FINALISED -> PAYMENT_PENDING -> PAID -> CLOSED`.
  - Finalising a bill aggregates non-rejected/non-cancelled order items, applies outlet tax rate (e.g. 5% GST) and manager-approved discounts, and locks `totalAmount`.
  - A bill cannot close while payable orders are unserved/active or unresolved payment attempts exist.
  - Online payments transition to `PAID` only upon verified HMAC-SHA256 webhook or server-side reconciliation.

## 5. Real-Time Synchronization & Offline Resilience
- Socket.IO rooms scoped by `outlet:<outletId>` (for staff KDS, Waiter, Cashier, Owner) and `session:<sessionId>` (for customers).
- Events: `order.created`, `order.status_changed`, `service_request.created`, `service_request.updated`, `bill.updated`, `payment.verified`, `session.closed`, `menu.updated`.
- Clients display an offline banner on disconnect, block unconfirmed mutations, and automatically fetch authoritative state on reconnect.
