import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { signWebhookPayload } from '../src/routes/webhook.routes';

const app = createApp();

describe('Shiivaaye Snack Hub API Integration & Security Tests', () => {
  let ownerToken = '';
  let chefToken = '';
  let waiterToken = '';
  let outletId = '';
  let availableItemId = '';
  let sessionId = '';
  let sessionToken = '';
  let createdOrderId = '';
  let billId = '';

  beforeAll(async () => {
    const [ownerLogin, chefLogin, waiterLogin] = await Promise.all([
      request(app).post('/api/auth/login').send({ email: 'owner@shiivaaye.io', password: 'Staff@123' }),
      request(app).post('/api/auth/login').send({ email: 'chef@shiivaaye.io', password: 'Staff@123' }),
      request(app).post('/api/auth/login').send({ email: 'waiter@shiivaaye.io', password: 'Staff@123' }),
    ]);

    ownerToken = ownerLogin.body.token;
    outletId = ownerLogin.body.user.outletId;
    chefToken = chefLogin.body.token;
    waiterToken = waiterLogin.body.token;

    const items = await prisma.menuItem.findMany({ where: { outletId, isAvailable: true } });
    availableItemId = items[0].id;
  });

  it('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('Super Admin routes and login are completely removed / inaccessible', async () => {
    const adminRoute = await request(app)
      .get('/api/admin/tenants')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(adminRoute.status).toBe(404);

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@dineflow.io', password: 'Admin@123' });
    expect(adminLogin.status).toBe(401);
  });

  it('Storefront and QR resolution work for Shiivaaye Snack Hub and reject mismatches', async () => {
    const storefront = await request(app).get('/api/sessions/storefront/shiivaaye-snack-hub');
    expect(storefront.status).toBe(200);
    expect(storefront.body.tenant.name).toBe('Shiivaaye Snack Hub');
    expect(storefront.body.categories.length).toBe(20);

    const mismatch = await request(app).get('/api/sessions/qr/qr-shiivaaye-t01?slug=other-cafe');
    expect(mismatch.status).toBe(404);
    expect(mismatch.body.code).toBe('TENANT_QR_MISMATCH');

    const matched = await request(app).get('/api/sessions/qr/qr-shiivaaye-t01?slug=shiivaaye-snack-hub');
    expect(matched.status).toBe(200);
    expect(matched.body.table.code).toBe('T-01');
  });

  it('Protected outlet overview requires authentication', async () => {
    const unauth = await request(app).get(`/api/outlets/${outletId}/overview`);
    expect(unauth.status).toBe(401);

    const auth = await request(app)
      .get(`/api/outlets/${outletId}/overview`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(auth.status).toBe(200);
  });

  it('Opens dining session, masks phone number, and enforces idempotent order submission', async () => {
    const sessRes = await request(app).post('/api/sessions').send({
      qrToken: 'qr-shiivaaye-t02',
      customerPhone: '+919988776655',
      customerName: 'Test Diner',
      guestCount: 3,
    });
    expect(sessRes.status).toBe(201);
    sessionId = sessRes.body.session.id;
    sessionToken = sessRes.body.session.sessionToken;

    const getSess = await request(app)
      .get(`/api/sessions/${sessionId}`)
      .set('x-session-token', sessionToken);
    expect(getSess.status).toBe(200);
    expect(getSess.body.session.customerPhone).toContain('******');

    const idemKey = `test-order-${Date.now()}`;
    const ord1 = await request(app)
      .post('/api/orders')
      .set('x-session-token', sessionToken)
      .send({
        idempotencyKey: idemKey,
        items: [{ menuItemId: availableItemId, quantity: 2 }],
      });
    expect(ord1.status).toBe(201);
    createdOrderId = ord1.body.order.id;

    const ord2 = await request(app)
      .post('/api/orders')
      .set('x-session-token', sessionToken)
      .send({
        idempotencyKey: idemKey,
        items: [{ menuItemId: availableItemId, quantity: 2 }],
      });
    expect(ord2.status).toBe(200);
    expect(ord2.body.deduplicated).toBe(true);
    expect(ord2.body.order.id).toBe(createdOrderId);
  });

  it('Enforces order lifecycle & manager approval for post-acceptance cancellation', async () => {
    const acc = await request(app)
      .patch(`/api/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${chefToken}`)
      .send({ status: 'ACCEPTED' });
    expect(acc.status).toBe(200);

    const cancelByChef = await request(app)
      .patch(`/api/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${chefToken}`)
      .send({ status: 'CANCELLED', reason: 'Customer changed mind' });
    expect(cancelByChef.status).toBe(403);

    const ready = await request(app)
      .patch(`/api/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${chefToken}`)
      .send({ status: 'READY' });
    expect(ready.status).toBe(200);
  });

  it('Finalises bill, enforces signed webhook verification, generates receipt, and closes session', async () => {
    const fin = await request(app)
      .post(`/api/bills/session/${sessionId}/finalise`)
      .set('x-session-token', sessionToken);
    expect(fin.status).toBe(200);
    billId = fin.body.bill.id;

    const payInit = await request(app)
      .post(`/api/bills/${billId}/payments`)
      .set('x-session-token', sessionToken)
      .send({ method: 'UPI', idempotencyKey: `pay-${Date.now()}` });
    expect(payInit.status).toBe(201);
    const providerRef = payInit.body.payment.providerRef;

    const webhookBody = { providerRef, status: 'PAID' };

    const badHook = await request(app)
      .post('/api/webhooks/payment')
      .set('x-webhook-signature', 'invalid-sig')
      .send(webhookBody);
    expect(badHook.status).toBe(401);

    const validSig = signWebhookPayload(JSON.stringify(webhookBody));
    const goodHook = await request(app)
      .post('/api/webhooks/payment')
      .set('x-webhook-signature', validSig)
      .send(webhookBody);
    expect(goodHook.status).toBe(200);
    expect(goodHook.body.verified).toBe(true);
    expect(goodHook.body.receipt.receiptRef).toMatch(/^RCPT-/);

    const closedOrd = await request(app)
      .post('/api/orders')
      .set('x-session-token', sessionToken)
      .send({
        idempotencyKey: `after-close-${Date.now()}`,
        items: [{ menuItemId: availableItemId, quantity: 1 }],
      });
    expect(closedOrd.status).toBe(400);
    expect(closedOrd.body.code).toBe('SESSION_CLOSED');
  });

  it('Delivers role-scoped notifications, Call Waiter cooldown, and accurate analytics', async () => {
    const sess2 = await request(app).post('/api/sessions').send({
      qrToken: 'qr-shiivaaye-t03',
      customerPhone: '+919876500000',
      customerName: 'Notif Diner',
      guestCount: 2,
    });
    expect(sess2.status).toBe(201);
    const s2Id = sess2.body.session.id;
    const s2Tok = sess2.body.session.sessionToken;

    // Call Waiter + cooldown deduplication
    const cw1 = await request(app)
      .post(`/api/sessions/${s2Id}/service-requests`)
      .set('x-session-token', s2Tok)
      .send({ type: 'CALL_WAITER' });
    expect(cw1.status).toBe(201);

    const cw2 = await request(app)
      .post(`/api/sessions/${s2Id}/service-requests`)
      .set('x-session-token', s2Tok)
      .send({ type: 'CALL_WAITER' });
    expect(cw2.status).toBe(200);
    expect(cw2.body.deduplicated).toBe(true);

    // Waiter receives persisted Call Waiter notification
    const waiterNotifs = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${waiterToken}`);
    expect(waiterNotifs.status).toBe(200);
    expect(waiterNotifs.body.notifications.some((n: any) => n.category === 'ASSISTANCE')).toBe(true);

    // Cross-session customer notification isolation
    const crossCust = await request(app)
      .get(`/api/notifications/session/${sessionId}`)
      .set('x-session-token', s2Tok);
    expect(crossCust.status).toBe(403);

    // Analytics endpoint returns structured IST metrics
    const analytics = await request(app)
      .get(`/api/outlets/${outletId}/analytics?range=today`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.timezone).toBe('Asia/Kolkata');
    expect(analytics.body.kpis.totalOrders).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(analytics.body.revenueTrend)).toBe(true);
    expect(Array.isArray(analytics.body.peakHours)).toBe(true);
  });
});
