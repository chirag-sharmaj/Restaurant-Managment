import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { emitOutletEvent, emitSessionEvent } from '../lib/socket';
import { assertTenantAccess, requireAuth, requireRole, requireStaffOrCustomerSession } from '../middleware/auth';
import { AppError } from '../middleware/error';
import { recordAuditEvent } from '../services/audit.service';
import { getBillDetails, recalculateOpenBill } from '../services/billing.service';
import { notifyCustomerSession, notifyRoles } from '../services/notification.service';

const router = Router();

// FR-07: Get itemised bill for a session
router.get('/session/:sessionId', requireStaffOrCustomerSession, async (req, res, next) => {
  try {
    const details = await getBillDetails(String(req.params.sessionId));
    if (req.user) {
      assertTenantAccess(req.user, details.bill.tenantId);
    } else if (req.diningSession?.id !== req.params.sessionId) {
      throw new AppError('Forbidden', 403, 'FORBIDDEN');
    }
    res.json(details);
  } catch (err) {
    next(err);
  }
});

// Apply approved discount (Owner/Manager only)
router.post('/session/:sessionId/discount', requireAuth, requireRole('OWNER', 'MANAGER'), async (req, res, next) => {
  try {
    const { amount, reason } = z
      .object({
        amount: z.number().min(0),
        reason: z.string().min(3).max(200),
      })
      .parse(req.body);

    const bill = await recalculateOpenBill(String(req.params.sessionId));
    assertTenantAccess(req.user!, bill.tenantId);
    if (bill.status !== 'OPEN') throw new AppError('Cannot discount a finalised or paid bill', 400, 'BILL_LOCKED');

    await prisma.bill.update({
      where: { id: bill.id },
      data: { discountAmount: amount, discountReason: reason },
    });

    const updated = await recalculateOpenBill(String(req.params.sessionId));
    await recordAuditEvent({
      tenantId: bill.tenantId,
      outletId: bill.outletId,
      actorUserId: req.user!.userId,
      actorRole: req.user!.role,
      action: 'BILL_DISCOUNT_APPLIED',
      entityType: 'Bill',
      entityId: bill.id,
      reason,
      metadata: { amount },
    });

    emitOutletEvent(bill.outletId, 'bill.updated', updated);
    emitSessionEvent(String(req.params.sessionId), 'bill.updated', updated);
    res.json({ bill: updated });
  } catch (err) {
    next(err);
  }
});

// Finalise bill and lock final amount before payment
router.post('/session/:sessionId/finalise', requireStaffOrCustomerSession, async (req, res, next) => {
  try {
    const bill = await recalculateOpenBill(String(req.params.sessionId));
    if (req.user) assertTenantAccess(req.user, bill.tenantId);
    else if (req.diningSession?.id !== req.params.sessionId) throw new AppError('Forbidden', 403, 'FORBIDDEN');

    if (bill.status === 'PAID' || bill.status === 'CLOSED') {
      res.json({ bill });
      return;
    }

    // Check that no orders are still SUBMITTED (unacknowledged)
    const pendingOrders = await prisma.order.count({
      where: {
        sessionId: String(req.params.sessionId),
        status: { in: ['SUBMITTED'] },
      },
    });
    if (pendingOrders > 0) {
      throw new AppError('Cannot finalise bill while unaccepted orders remain in queue', 400, 'OUTSTANDING_ORDERS');
    }

    const locked = await prisma.bill.update({
      where: { id: bill.id },
      data: {
        status: 'FINALISED',
        lockedAt: bill.lockedAt ?? new Date(),
      },
    });

    emitOutletEvent(bill.outletId, 'bill.updated', locked);
    emitSessionEvent(String(req.params.sessionId), 'bill.updated', locked);

    res.json({ bill: locked });
  } catch (err) {
    next(err);
  }
});

// FR-08: Create payment attempt (UPI/Card gateway or Counter Cash)
router.post('/:billId/payments', requireStaffOrCustomerSession, async (req, res, next) => {
  try {
    const body = z
      .object({
        method: z.enum(['UPI', 'CARD', 'CASH']),
        idempotencyKey: z.string().min(4).optional(),
      })
      .parse(req.body);

    const idempotencyKey =
      (req.headers['idempotency-key'] as string | undefined) || body.idempotencyKey || uuidv4();

    // Idempotency check
    const existingPayment = await prisma.payment.findUnique({ where: { idempotencyKey } });
    if (existingPayment) {
      res.json({ payment: existingPayment, deduplicated: true });
      return;
    }

    const bill = await prisma.bill.findUnique({
      where: { id: String(req.params.billId) },
      include: { session: true },
    });
    if (!bill) throw new AppError('Bill not found', 404, 'BILL_NOT_FOUND');

    if (req.user) assertTenantAccess(req.user, bill.tenantId);
    else if (req.diningSession?.id !== bill.sessionId) throw new AppError('Forbidden', 403, 'FORBIDDEN');

    if (bill.status === 'PAID' || bill.status === 'CLOSED') {
      throw new AppError('Bill is already paid', 400, 'ALREADY_PAID');
    }

    // Cash payment verification is staff-only (Cashier / Manager / Owner)
    if (body.method === 'CASH') {
      if (!req.user || !['CASHIER', 'MANAGER', 'OWNER'].includes(req.user.role)) {
        throw new AppError('Only authorised staff (Cashier/Manager/Owner) can verify counter cash payments', 403, 'CASH_STAFF_ONLY');
      }

      const details = await getBillDetails(bill.sessionId);
      const receiptRef = `RCPT-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

      const result = await prisma.$transaction(async (tx) => {
        const payment = await tx.payment.create({
          data: {
            tenantId: bill.tenantId,
            outletId: bill.outletId,
            billId: bill.id,
            amount: bill.totalAmount,
            method: 'CASH',
            provider: 'COUNTER_CASH',
            providerRef: `CASH-${uuidv4().slice(0, 8).toUpperCase()}`,
            idempotencyKey,
            status: 'PAID',
            verifiedByUserId: req.user!.userId,
          },
        });

        const updatedBill = await tx.bill.update({
          where: { id: bill.id },
          data: { status: 'PAID', paidAt: new Date(), lockedAt: bill.lockedAt ?? new Date() },
        });

        const receipt = await tx.receipt.create({
          data: {
            tenantId: bill.tenantId,
            outletId: bill.outletId,
            billId: bill.id,
            receiptRef,
            itemsSnapshot: JSON.stringify(details.lines),
            totalPaid: bill.totalAmount,
            paymentMethod: 'CASH',
          },
        });

        await tx.diningSession.update({
          where: { id: bill.sessionId },
          data: { status: 'CLOSED', closedAt: new Date() },
        });

        await tx.table.update({
          where: { id: bill.session.tableId },
          data: { status: 'AVAILABLE' },
        });

        return { payment, bill: updatedBill, receipt };
      });

      await recordAuditEvent({
        tenantId: bill.tenantId,
        outletId: bill.outletId,
        actorUserId: req.user.userId,
        actorRole: req.user.role,
        action: 'PAYMENT_CASH_VERIFIED',
        entityType: 'Payment',
        entityId: result.payment.id,
        metadata: { amount: bill.totalAmount, receiptRef },
      });

      emitOutletEvent(bill.outletId, 'payment.verified', result);
      emitSessionEvent(bill.sessionId, 'payment.verified', result);
      emitSessionEvent(bill.sessionId, 'session.closed', { sessionId: bill.sessionId });
      emitOutletEvent(bill.outletId, 'table.updated', { tableId: bill.session.tableId, status: 'AVAILABLE' });

      await notifyRoles({
        tenantId: bill.tenantId,
        outletId: bill.outletId,
        roles: ['CASHIER', 'OWNER'],
        category: 'PAYMENT',
        severity: 'SUCCESS',
        title: `Cash Payment Verified — ₹${bill.totalAmount.toFixed(2)}`,
        message: `Receipt ${receiptRef} issued for Table ${details.table.code}.`,
        tableCode: details.table.code,
        actionTab: 'CASHIER',
        dedupePrefix: `pay-verified-${result.payment.id}`,
      });

      await notifyCustomerSession({
        tenantId: bill.tenantId,
        outletId: bill.outletId,
        sessionId: bill.sessionId,
        category: 'PAYMENT',
        severity: 'SUCCESS',
        title: 'Payment Completed',
        message: `₹${bill.totalAmount.toFixed(2)} received. Receipt ${receiptRef} is ready.`,
        tableCode: details.table.code,
        actionTab: 'BILL',
        dedupeKey: `cust-pay-verified-${result.payment.id}`,
      });

      res.status(201).json(result);
      return;
    }

    // Online payment (UPI / CARD): lock bill to PAYMENT_PENDING and create pending gateway order
    const providerRef = `gw_ord_${uuidv4().slice(0, 12)}`;
    const [payment, updatedBill] = await prisma.$transaction([
      prisma.payment.create({
        data: {
          tenantId: bill.tenantId,
          outletId: bill.outletId,
          billId: bill.id,
          amount: bill.totalAmount,
          method: body.method,
          provider: 'RAZORPAY_SANDBOX',
          providerRef,
          idempotencyKey,
          status: 'PENDING',
        },
      }),
      prisma.bill.update({
        where: { id: bill.id },
        data: { status: 'PAYMENT_PENDING', lockedAt: bill.lockedAt ?? new Date() },
      }),
    ]);

    emitOutletEvent(bill.outletId, 'bill.updated', updatedBill);
    emitSessionEvent(bill.sessionId, 'bill.updated', updatedBill);

    res.status(201).json({
      payment,
      bill: updatedBill,
      gatewayCheckout: {
        provider: 'RAZORPAY_SANDBOX',
        orderId: providerRef,
        amount: bill.totalAmount,
        currency: 'INR',
      },
    });
  } catch (err) {
    next(err);
  }
});

// Refund / void payment (Owner/Manager/Cashier with reason & audit trail)
router.post('/:billId/refund', requireAuth, requireRole('OWNER', 'MANAGER', 'CASHIER'), async (req, res, next) => {
  try {
    const { reason } = z.object({ reason: z.string().min(4).max(250) }).parse(req.body);
    const bill = await prisma.bill.findUnique({
      where: { id: String(req.params.billId) },
      include: { payments: { where: { status: 'PAID' } } },
    });
    if (!bill) throw new AppError('Bill not found', 404, 'BILL_NOT_FOUND');
    assertTenantAccess(req.user!, bill.tenantId);

    if (bill.payments.length === 0) {
      throw new AppError('No paid payment found to refund', 400, 'NO_PAID_PAYMENT');
    }

    const targetPayment = bill.payments[0];
    await prisma.$transaction([
      prisma.payment.update({
        where: { id: targetPayment.id },
        data: { status: 'REFUNDED', failureReason: reason },
      }),
      prisma.bill.update({
        where: { id: bill.id },
        data: { status: 'CLOSED', closedAt: new Date() },
      }),
    ]);

    await recordAuditEvent({
      tenantId: bill.tenantId,
      outletId: bill.outletId,
      actorUserId: req.user!.userId,
      actorRole: req.user!.role,
      action: 'PAYMENT_REFUNDED',
      entityType: 'Payment',
      entityId: targetPayment.id,
      reason,
      metadata: { amount: targetPayment.amount },
    });

    emitOutletEvent(bill.outletId, 'bill.updated', { id: bill.id, status: 'CLOSED' });
    res.json({ ok: true, refundedPaymentId: targetPayment.id });
  } catch (err) {
    next(err);
  }
});

// FR-09: Get printable receipt
router.get('/:billId/receipt', requireStaffOrCustomerSession, async (req, res, next) => {
  try {
    const bill = await prisma.bill.findUnique({
      where: { id: String(req.params.billId) },
      include: {
        receipt: true,
        outlet: { include: { tenant: { select: { name: true, brandColor: true } } } },
        session: { include: { table: true } },
        payments: { where: { status: 'PAID' }, take: 1 },
      },
    });

    if (!bill) throw new AppError('Bill not found', 404, 'BILL_NOT_FOUND');
    if (req.user) assertTenantAccess(req.user, bill.tenantId);
    else if (req.diningSession?.id !== bill.sessionId) throw new AppError('Forbidden', 403, 'FORBIDDEN');

    if (!bill.receipt) throw new AppError('Receipt not yet issued (bill unpaid)', 404, 'RECEIPT_NOT_READY');

    res.json({
      receipt: {
        ...bill.receipt,
        items: JSON.parse(bill.receipt.itemsSnapshot),
        billNumber: bill.billNumber,
        subtotal: bill.subtotal,
        taxAmount: bill.taxAmount,
        serviceCharge: bill.serviceCharge,
        discountAmount: bill.discountAmount,
        totalAmount: bill.totalAmount,
        tableCode: bill.session.table.code,
        outlet: {
          name: bill.outlet.name,
          address: bill.outlet.address,
          gstNumber: bill.outlet.gstNumber,
          phone: bill.outlet.phone,
          tenantName: bill.outlet.tenant.name,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
