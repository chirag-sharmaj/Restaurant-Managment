import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { emitOutletEvent, emitSessionEvent } from '../lib/socket';
import { AppError } from '../middleware/error';
import { recordAuditEvent } from '../services/audit.service';
import { getBillDetails } from '../services/billing.service';
import { notifyCustomerSession, notifyRoles } from '../services/notification.service';

const router = Router();

export function signWebhookPayload(rawBody: string): string {
  return crypto.createHmac('sha256', env.WEBHOOK_SECRET).update(rawBody).digest('hex');
}

async function processVerifiedWebhook(payload: {
  providerRef: string;
  status: 'PAID' | 'FAILED' | 'EXPIRED';
  failureReason?: string;
}) {
  const payment = await prisma.payment.findFirst({
    where: { providerRef: payload.providerRef },
    include: { bill: { include: { session: true } } },
  });

  if (!payment) {
    throw new AppError('Payment record not found for providerRef', 404, 'PAYMENT_NOT_FOUND');
  }

  // Idempotent: if already PAID, return safely
  if (payment.status === 'PAID') {
    return { payment, bill: payment.bill, alreadyProcessed: true };
  }

  if (payload.status === 'FAILED' || payload.status === 'EXPIRED') {
    const [updatedPayment, updatedBill] = await prisma.$transaction([
      prisma.payment.update({
        where: { id: payment.id },
        data: { status: payload.status, failureReason: payload.failureReason || 'Gateway payment failed' },
      }),
      // Return bill to FINALISED so customer can retry without duplicate charges
      prisma.bill.update({
        where: { id: payment.billId },
        data: { status: 'FINALISED' },
      }),
    ]);

    emitOutletEvent(payment.outletId, 'bill.updated', updatedBill);
    emitSessionEvent(payment.bill.sessionId, 'payment.failed', {
      payment: updatedPayment,
      bill: updatedBill,
    });

    await notifyRoles({
      tenantId: payment.tenantId,
      outletId: payment.outletId,
      roles: ['CASHIER', 'OWNER'],
      category: 'PAYMENT',
      severity: 'URGENT',
      title: `Payment ${payload.status} — ₹${payment.amount.toFixed(2)}`,
      message: payload.failureReason || 'Online payment attempt failed. Customer may retry or pay at counter.',
      actionTab: 'CASHIER',
    });

    await notifyCustomerSession({
      tenantId: payment.tenantId,
      outletId: payment.outletId,
      sessionId: payment.bill.sessionId,
      category: 'PAYMENT',
      severity: 'ERROR',
      title: 'Payment Failed',
      message: `${payload.failureReason || 'Payment was not completed.'} You can retry safely without duplicate charges.`,
      actionTab: 'BILL',
    });

    return { payment: updatedPayment, bill: updatedBill };
  }

  // Verified PAID
  const details = await getBillDetails(payment.bill.sessionId);
  const receiptRef = `RCPT-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

  const result = await prisma.$transaction(async (tx) => {
    const updatedPayment = await tx.payment.update({
      where: { id: payment.id },
      data: { status: 'PAID' },
    });

    const updatedBill = await tx.bill.update({
      where: { id: payment.billId },
      data: { status: 'PAID', paidAt: new Date() },
    });

    const receipt = await tx.receipt.create({
      data: {
        tenantId: payment.tenantId,
        outletId: payment.outletId,
        billId: payment.billId,
        receiptRef,
        itemsSnapshot: JSON.stringify(details.lines),
        totalPaid: payment.amount,
        paymentMethod: payment.method,
      },
    });

    await tx.diningSession.update({
      where: { id: payment.bill.sessionId },
      data: { status: 'CLOSED', closedAt: new Date() },
    });

    await tx.table.update({
      where: { id: payment.bill.session.tableId },
      data: { status: 'AVAILABLE' },
    });

    return { payment: updatedPayment, bill: updatedBill, receipt };
  });

  await recordAuditEvent({
    tenantId: payment.tenantId,
    outletId: payment.outletId,
    actorRole: 'PAYMENT_WEBHOOK',
    action: 'PAYMENT_GATEWAY_VERIFIED',
    entityType: 'Payment',
    entityId: payment.id,
    metadata: { providerRef: payload.providerRef, amount: payment.amount, receiptRef },
  });

  emitOutletEvent(payment.outletId, 'payment.verified', result);
  emitSessionEvent(payment.bill.sessionId, 'payment.verified', result);
  emitSessionEvent(payment.bill.sessionId, 'session.closed', { sessionId: payment.bill.sessionId });
  emitOutletEvent(payment.outletId, 'table.updated', {
    tableId: payment.bill.session.tableId,
    status: 'AVAILABLE',
  });

  await notifyRoles({
    tenantId: payment.tenantId,
    outletId: payment.outletId,
    roles: ['CASHIER', 'OWNER'],
    category: 'PAYMENT',
    severity: 'SUCCESS',
    title: `Online Payment Verified — ₹${payment.amount.toFixed(2)}`,
    message: `${payment.method} payment confirmed for Table ${details.table.code}. Receipt ${receiptRef} issued.`,
    tableCode: details.table.code,
    actionTab: 'CASHIER',
    dedupePrefix: `pay-verified-${payment.id}`,
  });

  await notifyCustomerSession({
    tenantId: payment.tenantId,
    outletId: payment.outletId,
    sessionId: payment.bill.sessionId,
    category: 'PAYMENT',
    severity: 'SUCCESS',
    title: 'Payment Verified',
    message: `₹${payment.amount.toFixed(2)} paid via ${payment.method}. Receipt ${receiptRef} is ready.`,
    tableCode: details.table.code,
    actionTab: 'BILL',
    dedupeKey: `cust-pay-verified-${payment.id}`,
  });

  return result;
}

const webhookSchema = z.object({
  providerRef: z.string(),
  status: z.enum(['PAID', 'FAILED', 'EXPIRED']),
  failureReason: z.string().optional(),
});

// Signed webhook endpoint (requires valid HMAC-SHA256 signature in x-webhook-signature)
router.post('/payment', async (req, res, next) => {
  try {
    const signature = req.headers['x-webhook-signature'] as string | undefined;
    if (!signature) {
      throw new AppError('Missing x-webhook-signature header', 401, 'MISSING_SIGNATURE');
    }

    const rawBody = JSON.stringify(req.body);
    const expected = signWebhookPayload(rawBody);
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);

    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      throw new AppError('Invalid webhook signature', 401, 'INVALID_SIGNATURE');
    }

    const payload = webhookSchema.parse(req.body);
    const result = await processVerifiedWebhook(payload);
    res.json({ verified: true, ...result });
  } catch (err) {
    next(err);
  }
});

// Sandbox gateway simulator endpoint (for hosted checkout UI simulation in dev/demo)
router.post('/payment/sandbox-simulate', async (req, res, next) => {
  try {
    const payload = webhookSchema.parse(req.body);
    const result = await processVerifiedWebhook(payload);
    res.json({ simulated: true, verified: true, ...result });
  } catch (err) {
    next(err);
  }
});

export default router;
