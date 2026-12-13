import { Router } from 'express';
import bcrypt from 'bcryptjs';
import QRCode from 'qrcode';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { assertTenantAccess, requireAuth, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/error';
import { recordAuditEvent } from '../services/audit.service';

const router = Router();
router.use(requireAuth);

async function getAuthorizedOutlet(outletId: string, reqUser: Express.Request['user']) {
  const outlet = await prisma.outlet.findUnique({ where: { id: outletId }, include: { tenant: true } });
  if (!outlet) throw new AppError('Outlet not found', 404, 'OUTLET_NOT_FOUND');
  assertTenantAccess(reqUser!, outlet.tenantId);
  return outlet;
}

router.get('/:outletId/overview', async (req, res, next) => {
  try {
    const outlet = await getAuthorizedOutlet(String(req.params.outletId), req.user);

    const [tables, activeOrders, openServiceRequests, todayBills] = await Promise.all([
      prisma.table.findMany({
        where: { outletId: outlet.id },
        include: {
          waiter: { select: { id: true, name: true } },
          qrTokens: { where: { isActive: true }, take: 1 },
          sessions: {
            where: { status: 'ACTIVE' },
            take: 1,
            include: {
              bill: true,
              _count: { select: { orders: true } },
            },
          },
        },
        orderBy: { code: 'asc' },
      }),
      prisma.order.findMany({
        where: { outletId: outlet.id, status: { in: ['SUBMITTED', 'ACCEPTED', 'PREPARING', 'READY'] } },
        include: {
          items: true,
          session: { include: { table: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.serviceRequest.findMany({
        where: { outletId: outlet.id, status: { in: ['OPEN', 'ACKNOWLEDGED'] } },
        include: { session: { include: { table: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.bill.findMany({
        where: {
          outletId: outlet.id,
          status: { in: ['PAID', 'CLOSED'] },
          createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
        },
      }),
    ]);

    const todaySales = +todayBills.reduce((s, b) => s + b.totalAmount, 0).toFixed(2);

    // Mask customer phone numbers in staff overview unless needed
    const sanitizedTables = tables.map((t) => ({
      ...t,
      sessions: t.sessions.map((s) => ({
        ...s,
        customerPhone: s.customerPhone.replace(/(\+\d{2}|\d{2})\d{6}(\d{2})/, '$1******$2'),
      })),
    }));

    res.json({
      outlet,
      tables: sanitizedTables,
      activeOrders,
      openServiceRequests,
      metrics: {
        todaySales,
        paidBillsCount: todayBills.length,
        activeOrdersCount: activeOrders.length,
        occupiedTablesCount: tables.filter((t) => t.sessions.length > 0).length,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:outletId/settings', requireRole('OWNER', 'MANAGER'), async (req, res, next) => {
  try {
    const outlet = await getAuthorizedOutlet(String(req.params.outletId), req.user);
    const body = z
      .object({
        name: z.string().min(2).optional(),
        address: z.string().min(4).optional(),
        phone: z.string().optional(),
        gstNumber: z.string().optional(),
        taxRatePct: z.number().min(0).max(30).optional(),
        serviceChargePct: z.number().min(0).max(20).optional(),
      })
      .parse(req.body);

    const updated = await prisma.outlet.update({
      where: { id: outlet.id },
      data: body,
    });

    await recordAuditEvent({
      tenantId: outlet.tenantId,
      outletId: outlet.id,
      actorUserId: req.user!.userId,
      actorRole: req.user!.role,
      action: 'OUTLET_SETTINGS_UPDATED',
      entityType: 'Outlet',
      entityId: outlet.id,
      metadata: body,
    });

    res.json({ outlet: updated });
  } catch (err) {
    next(err);
  }
});

router.get('/:outletId/tables', async (req, res, next) => {
  try {
    const outlet = await getAuthorizedOutlet(String(req.params.outletId), req.user);
    const tables = await prisma.table.findMany({
      where: { outletId: outlet.id },
      include: {
        waiter: { select: { id: true, name: true } },
        qrTokens: { where: { isActive: true }, take: 1 },
      },
      orderBy: { code: 'asc' },
    });
    res.json({ tables });
  } catch (err) {
    next(err);
  }
});

router.post('/:outletId/tables', requireRole('OWNER', 'MANAGER'), async (req, res, next) => {
  try {
    const outlet = await getAuthorizedOutlet(String(req.params.outletId), req.user);
    const body = z
      .object({
        code: z.string().min(1).max(16),
        name: z.string().min(1).max(60),
        capacity: z.number().int().min(1).max(20).default(4),
        waiterId: z.string().optional(),
      })
      .parse(req.body);

    const tokenValue = `qr-${outlet.id.slice(0, 6)}-${uuidv4().slice(0, 8)}`;

    const table = await prisma.table.create({
      data: {
        tenantId: outlet.tenantId,
        outletId: outlet.id,
        code: body.code.toUpperCase(),
        name: body.name,
        capacity: body.capacity,
        waiterId: body.waiterId ?? null,
        qrTokens: {
          create: {
            tenantId: outlet.tenantId,
            outletId: outlet.id,
            token: tokenValue,
            isActive: true,
          },
        },
      },
      include: { qrTokens: true },
    });

    res.status(201).json({ table });
  } catch (err) {
    next(err);
  }
});

router.patch('/:outletId/tables/:tableId', requireRole('OWNER', 'MANAGER', 'WAITER'), async (req, res, next) => {
  try {
    const outlet = await getAuthorizedOutlet(String(req.params.outletId), req.user);
    const body = z
      .object({
        name: z.string().optional(),
        capacity: z.number().int().min(1).max(20).optional(),
        status: z.enum(['AVAILABLE', 'OCCUPIED', 'RESERVED', 'CLEANING']).optional(),
        waiterId: z.string().nullable().optional(),
      })
      .parse(req.body);

    const existing = await prisma.table.findUnique({ where: { id: String(req.params.tableId) } });
    if (!existing || existing.outletId !== outlet.id) {
      throw new AppError('Table not found in this outlet', 404, 'TABLE_NOT_FOUND');
    }

    const table = await prisma.table.update({
      where: { id: existing.id },
      data: body,
      include: { waiter: { select: { id: true, name: true } }, qrTokens: { where: { isActive: true } } },
    });

    res.json({ table });
  } catch (err) {
    next(err);
  }
});

router.get('/:outletId/tables/:tableId/qr', async (req, res, next) => {
  try {
    const outlet = await getAuthorizedOutlet(String(req.params.outletId), req.user);
    const table = await prisma.table.findUnique({
      where: { id: String(req.params.tableId) },
      include: { qrTokens: { where: { isActive: true }, take: 1 } },
    });
    if (!table || table.outletId !== outlet.id) {
      throw new AppError('Table not found', 404, 'TABLE_NOT_FOUND');
    }
    const token = table.qrTokens[0]?.token;
    if (!token) throw new AppError('No active QR token for table', 404, 'QR_NOT_FOUND');

    const baseUrl = (req.query.baseUrl as string) || 'http://localhost:5173';
    const url = `${baseUrl}/r/${outlet.tenant.slug}/q/${token}`;
    const qrDataUrl = await QRCode.toDataURL(url, { width: 320, margin: 2 });

    res.json({ token, url, qrDataUrl, tableCode: table.code, tableName: table.name });
  } catch (err) {
    next(err);
  }
});

router.get('/:outletId/staff', requireRole('OWNER', 'MANAGER'), async (req, res, next) => {
  try {
    const outlet = await getAuthorizedOutlet(String(req.params.outletId), req.user);
    const staff = await prisma.user.findMany({
      where: { tenantId: outlet.tenantId, outletId: outlet.id },
      select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    res.json({ staff });
  } catch (err) {
    next(err);
  }
});

router.post('/:outletId/staff', requireRole('OWNER', 'MANAGER'), async (req, res, next) => {
  try {
    const outlet = await getAuthorizedOutlet(String(req.params.outletId), req.user);
    const body = z
      .object({
        name: z.string().min(2),
        email: z.string().email(),
        password: z.string().min(6).default('Staff@123'),
        role: z.enum(['MANAGER', 'CHEF', 'WAITER', 'CASHIER']),
      })
      .parse(req.body);

    const existing = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    if (existing) throw new AppError('Email already in use', 409, 'EMAIL_EXISTS');

    const passwordHash = await bcrypt.hash(body.password, 10);
    const user = await prisma.user.create({
      data: {
        tenantId: outlet.tenantId,
        outletId: outlet.id,
        name: body.name,
        email: body.email.toLowerCase(),
        passwordHash,
        role: body.role,
      },
      select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
    });

    await recordAuditEvent({
      tenantId: outlet.tenantId,
      outletId: outlet.id,
      actorUserId: req.user!.userId,
      actorRole: req.user!.role,
      action: 'STAFF_CREATED',
      entityType: 'User',
      entityId: user.id,
      metadata: { role: user.role },
    });

    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
});

router.patch('/:outletId/staff/:userId', requireRole('OWNER', 'MANAGER'), async (req, res, next) => {
  try {
    const outlet = await getAuthorizedOutlet(String(req.params.outletId), req.user);
    const body = z
      .object({
        role: z.enum(['MANAGER', 'CHEF', 'WAITER', 'CASHIER']).optional(),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);

    const target = await prisma.user.findUnique({ where: { id: String(req.params.userId) } });
    if (!target || target.tenantId !== outlet.tenantId) {
      throw new AppError('Staff member not found', 404, 'USER_NOT_FOUND');
    }

    const user = await prisma.user.update({
      where: { id: target.id },
      data: body,
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });

    res.json({ user });
  } catch (err) {
    next(err);
  }
});

function getIstRange(range: string, startStr?: string, endStr?: string): { gte: Date; lte: Date } {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const y = nowIst.getUTCFullYear();
  const m = nowIst.getUTCMonth();
  const d = nowIst.getUTCDate();

  const istStartOfDay = (yr: number, mo: number, dy: number) =>
    new Date(Date.UTC(yr, mo, dy, 0, 0, 0, 0) - IST_OFFSET_MS);
  const istEndOfDay = (yr: number, mo: number, dy: number) =>
    new Date(Date.UTC(yr, mo, dy, 23, 59, 59, 999) - IST_OFFSET_MS);

  if (range === 'custom' && startStr && endStr) {
    const [sy, sm, sd] = startStr.split('-').map(Number);
    const [ey, em, ed] = endStr.split('-').map(Number);
    if (sy && sm && sd && ey && em && ed) {
      return { gte: istStartOfDay(sy, sm - 1, sd), lte: istEndOfDay(ey, em - 1, ed) };
    }
  }
  if (range === 'yesterday') {
    return { gte: istStartOfDay(y, m, d - 1), lte: istEndOfDay(y, m, d - 1) };
  }
  if (range === '7d') {
    return { gte: istStartOfDay(y, m, d - 6), lte: istEndOfDay(y, m, d) };
  }
  if (range === '30d') {
    return { gte: istStartOfDay(y, m, d - 29), lte: istEndOfDay(y, m, d) };
  }
  if (range === 'month') {
    return { gte: istStartOfDay(y, m, 1), lte: istEndOfDay(y, m, d) };
  }
  // Default: today
  return { gte: istStartOfDay(y, m, d), lte: istEndOfDay(y, m, d) };
}

function toIstDateKey(dt: Date): string {
  const ist = new Date(dt.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function toIstHour(dt: Date): number {
  const ist = new Date(dt.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.getUTCHours();
}

router.get('/:outletId/analytics', requireRole('OWNER', 'MANAGER'), async (req, res, next) => {
  try {
    const outlet = await getAuthorizedOutlet(String(req.params.outletId), req.user);
    const range = typeof req.query.range === 'string' ? req.query.range : '30d';
    const { gte, lte } = getIstRange(
      range,
      typeof req.query.start === 'string' ? req.query.start : undefined,
      typeof req.query.end === 'string' ? req.query.end : undefined,
    );

    const [payments, orders, feedbacks, tables] = await Promise.all([
      prisma.payment.findMany({
        where: { outletId: outlet.id, createdAt: { gte, lte } },
      }),
      prisma.order.findMany({
        where: { outletId: outlet.id, createdAt: { gte, lte } },
        include: {
          items: { include: { menuItem: { include: { category: true } } } },
          session: { include: { table: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.feedback.findMany({
        where: { outletId: outlet.id, createdAt: { gte, lte } },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      prisma.table.findMany({
        where: { outletId: outlet.id },
        orderBy: { code: 'asc' },
      }),
    ]);

    const paidPayments = payments.filter((p) => p.status === 'PAID');
    const refundedPayments = payments.filter((p) => p.status === 'REFUNDED');
    const collectedRevenue = +paidPayments.reduce((s, p) => s + p.amount, 0).toFixed(2);
    const refundedAmount = +refundedPayments.reduce((s, p) => s + p.amount, 0).toFixed(2);
    const netRevenue = +(collectedRevenue - refundedAmount).toFixed(2);

    const nonCancelledOrders = orders.filter((o) => o.status !== 'CANCELLED' && o.status !== 'REJECTED');
    const completedOrders = orders.filter((o) => o.status === 'SERVED').length;
    const cancelledOrders = orders.filter((o) => o.status === 'CANCELLED' || o.status === 'REJECTED').length;
    const pendingOrders = orders.filter((o) =>
      ['SUBMITTED', 'ACCEPTED', 'PREPARING', 'READY'].includes(o.status),
    ).length;

    let grossSales = 0;
    let totalItemsSold = 0;
    const prepDurations: number[] = [];

    const trendMap = new Map<string, { date: string; revenue: number; orders: number }>();
    const itemMap = new Map<string, { name: string; quantity: number; revenue: number }>();
    const categoryMap = new Map<string, { name: string; revenue: number; quantity: number }>();
    const statusMap = new Map<string, number>();
    const hourCounts = Array.from({ length: 24 }, (_, h) => ({
      hour: h,
      label: `${String(h).padStart(2, '0')}:00`,
      orders: 0,
    }));
    const tableMap = new Map<string, { tableCode: string; tableName: string; orders: number; revenue: number }>();
    for (const t of tables) {
      tableMap.set(t.code, { tableCode: t.code, tableName: t.name, orders: 0, revenue: 0 });
    }

    for (const order of orders) {
      statusMap.set(order.status, (statusMap.get(order.status) ?? 0) + 1);
      hourCounts[toIstHour(order.createdAt)].orders += 1;

      const dateKey = toIstDateKey(order.createdAt);
      const dayEntry = trendMap.get(dateKey) ?? { date: dateKey, revenue: 0, orders: 0 };
      dayEntry.orders += 1;

      if (order.status === 'REJECTED' || order.status === 'CANCELLED') {
        trendMap.set(dateKey, dayEntry);
        continue;
      }

      if (order.acceptedAt && order.readyAt) {
        const mins = (order.readyAt.getTime() - order.acceptedAt.getTime()) / 60000;
        if (mins >= 0 && mins <= 180) prepDurations.push(mins);
      }

      let orderGross = 0;
      for (const item of order.items) {
        if (item.status === 'REJECTED' || item.status === 'CANCELLED') continue;
        const mods: Array<{ priceDelta: number }> = JSON.parse(item.modifiersJson || '[]');
        const modTotal = mods.reduce((acc, m) => acc + (m.priceDelta || 0), 0);
        const lineRev = +((item.unitPrice + modTotal) * item.quantity).toFixed(2);
        orderGross += lineRev;
        totalItemsSold += item.quantity;

        const currItem = itemMap.get(item.itemName) ?? { name: item.itemName, quantity: 0, revenue: 0 };
        currItem.quantity += item.quantity;
        currItem.revenue = +(currItem.revenue + lineRev).toFixed(2);
        itemMap.set(item.itemName, currItem);

        const catName = item.menuItem?.category?.name || 'Other';
        const currCat = categoryMap.get(catName) ?? { name: catName, revenue: 0, quantity: 0 };
        currCat.revenue = +(currCat.revenue + lineRev).toFixed(2);
        currCat.quantity += item.quantity;
        categoryMap.set(catName, currCat);
      }

      grossSales += orderGross;
      dayEntry.revenue = +(dayEntry.revenue + orderGross).toFixed(2);
      trendMap.set(dateKey, dayEntry);

      const tblCode = order.session?.table?.code;
      if (tblCode) {
        const tbl = tableMap.get(tblCode) ?? {
          tableCode: tblCode,
          tableName: order.session.table.name,
          orders: 0,
          revenue: 0,
        };
        tbl.orders += 1;
        tbl.revenue = +(tbl.revenue + orderGross).toFixed(2);
        tableMap.set(tblCode, tbl);
      }
    }

    grossSales = +grossSales.toFixed(2);
    const avgOrderValue =
      nonCancelledOrders.length > 0 ? +(grossSales / nonCancelledOrders.length).toFixed(2) : 0;
    const avgPrepTimeMin =
      prepDurations.length > 0
        ? +(prepDurations.reduce((a, b) => a + b, 0) / prepDurations.length).toFixed(1)
        : null;

    const payMethodMap = new Map<string, { method: string; amount: number; count: number }>();
    for (const p of paidPayments) {
      const curr = payMethodMap.get(p.method) ?? { method: p.method, amount: 0, count: 0 };
      curr.amount = +(curr.amount + p.amount).toFixed(2);
      curr.count += 1;
      payMethodMap.set(p.method, curr);
    }

    const avgRating =
      feedbacks.length > 0
        ? +(feedbacks.reduce((s, f) => s + f.rating, 0) / feedbacks.length).toFixed(2)
        : null;
    const ratingDist = [5, 4, 3, 2, 1].map((r) => ({
      rating: r,
      count: feedbacks.filter((f) => f.rating === r).length,
    }));

    res.json({
      timezone: 'Asia/Kolkata',
      range,
      kpis: {
        grossSales,
        collectedRevenue,
        refundedAmount,
        netRevenue,
        totalOrders: orders.length,
        completedOrders,
        pendingOrders,
        cancelledOrders,
        avgOrderValue,
        avgPrepTimeMin,
        totalItemsSold,
      },
      // Backward-compatible summary fields
      totalRevenue: collectedRevenue,
      paidBillsCount: paidPayments.length,
      totalOrdersCount: orders.length,
      avgOrderValue,
      avgRating,
      feedbackCount: feedbacks.length,
      recentFeedback: feedbacks,
      topItems: Array.from(itemMap.values())
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 8),
      revenueTrend: Array.from(trendMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      categoryRevenue: Array.from(categoryMap.values()).sort((a, b) => b.revenue - a.revenue),
      paymentMethods: Array.from(payMethodMap.values()),
      orderStatuses: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
      peakHours: hourCounts.filter((h) => h.orders > 0 || (h.hour >= 10 && h.hour <= 23)),
      tablePerformance: Array.from(tableMap.values()),
      kitchenPerformance: {
        avgPrepTimeMin,
        readyOrServedCount: orders.filter((o) => o.status === 'READY' || o.status === 'SERVED').length,
        totalOrders: orders.length,
      },
      feedbackAnalytics: {
        avgRating,
        feedbackCount: feedbacks.length,
        distribution: ratingDist,
        recentFeedback: feedbacks,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:outletId/export.csv', requireRole('OWNER', 'MANAGER', 'CASHIER'), async (req, res, next) => {
  try {
    const outlet = await getAuthorizedOutlet(String(req.params.outletId), req.user);
    const bills = await prisma.bill.findMany({
      where: { outletId: outlet.id },
      include: { session: { include: { table: true } }, receipt: true },
      orderBy: { createdAt: 'desc' },
    });

    const header = 'BillNumber,Table,Subtotal,Tax,ServiceCharge,Discount,Total,Status,ReceiptRef,CreatedAt\n';
    const rows = bills
      .map((b) =>
        [
          b.billNumber,
          b.session.table.code,
          b.subtotal.toFixed(2),
          b.taxAmount.toFixed(2),
          b.serviceCharge.toFixed(2),
          b.discountAmount.toFixed(2),
          b.totalAmount.toFixed(2),
          b.status,
          b.receipt?.receiptRef ?? '',
          b.createdAt.toISOString(),
        ].join(','),
      )
      .join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="dineflow-${outlet.id.slice(0, 8)}-bills.csv"`);
    res.send(header + rows);
  } catch (err) {
    next(err);
  }
});

export default router;
