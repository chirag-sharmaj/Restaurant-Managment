import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { emitOutletEvent, emitSessionEvent } from '../lib/socket';
import { assertTenantAccess, requireAuth, requireRole, requireStaffOrCustomerSession } from '../middleware/auth';
import { AppError } from '../middleware/error';
import { recordAuditEvent } from '../services/audit.service';
import { notifyRoles } from '../services/notification.service';

const router = Router();

// Public storefront preview by restaurant slug (read-only branding + menu preview)
router.get('/storefront/:slug', async (req, res, next) => {
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { slug: String(req.params.slug) },
      include: {
        outlets: {
          where: { isActive: true },
          take: 1,
          include: {
            categories: {
              where: { isActive: true },
              orderBy: { sortOrder: 'asc' },
              include: {
                items: {
                  include: { modifiers: true },
                  orderBy: { name: 'asc' },
                },
              },
            },
          },
        },
      },
    });

    if (!tenant || tenant.status === 'SUSPENDED' || tenant.outlets.length === 0) {
      throw new AppError('Restaurant storefront not found', 404, 'STOREFRONT_NOT_FOUND');
    }

    const outlet = tenant.outlets[0];
    res.json({
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        tagline: tenant.tagline,
        brandColor: tenant.brandColor,
        accentColor: tenant.accentColor,
        surfaceColor: tenant.surfaceColor,
        fontHeading: tenant.fontHeading,
        logoUrl: tenant.logoUrl,
        faviconUrl: tenant.faviconUrl,
      },
      outlet: {
        id: outlet.id,
        name: outlet.name,
        address: outlet.address,
        phone: outlet.phone,
        currency: outlet.currency,
      },
      categories: outlet.categories,
    });
  } catch (err) {
    next(err);
  }
});

// FR-01: Resolve opaque QR token safely (with optional ?slug= mismatch guard)
router.get('/qr/:token', async (req, res, next) => {
  try {
    const qr = await prisma.qRToken.findUnique({
      where: { token: String(req.params.token) },
      include: {
        outlet: { include: { tenant: true } },
        table: true,
      },
    });

    if (!qr || !qr.isActive || !qr.outlet.isActive || qr.outlet.tenant.status === 'SUSPENDED') {
      throw new AppError('Invalid or disabled table QR code. Please ask staff for assistance.', 404, 'INVALID_QR');
    }

    const requestedSlug = typeof req.query.slug === 'string' ? req.query.slug.trim() : '';
    if (requestedSlug && requestedSlug !== qr.outlet.tenant.slug) {
      throw new AppError('This table QR code does not belong to this restaurant.', 404, 'TENANT_QR_MISMATCH');
    }

    const activeSession = await prisma.diningSession.findFirst({
      where: { tableId: qr.tableId, status: 'ACTIVE' },
      select: { id: true, guestCount: true, createdAt: true },
    });

    res.json({
      tenant: {
        id: qr.outlet.tenant.id,
        name: qr.outlet.tenant.name,
        slug: qr.outlet.tenant.slug,
        tagline: qr.outlet.tenant.tagline,
        brandColor: qr.outlet.tenant.brandColor,
        accentColor: qr.outlet.tenant.accentColor,
        surfaceColor: qr.outlet.tenant.surfaceColor,
        fontHeading: qr.outlet.tenant.fontHeading,
        logoUrl: qr.outlet.tenant.logoUrl,
        faviconUrl: qr.outlet.tenant.faviconUrl,
      },
      outlet: {
        id: qr.outlet.id,
        name: qr.outlet.name,
        address: qr.outlet.address,
        phone: qr.outlet.phone,
        currency: qr.outlet.currency,
        taxRatePct: qr.outlet.taxRatePct,
        serviceChargePct: qr.outlet.serviceChargePct,
      },
      table: {
        id: qr.table.id,
        code: qr.table.code,
        name: qr.table.name,
        capacity: qr.table.capacity,
      },
      hasActiveSession: Boolean(activeSession),
    });
  } catch (err) {
    next(err);
  }
});

// Open or join a dining session (customer via QR token, or staff assisted)
router.post('/', async (req, res, next) => {
  try {
    const body = z
      .object({
        qrToken: z.string().optional(),
        tableId: z.string().optional(),
        customerPhone: z.string().min(6).max(20),
        customerName: z.string().max(60).optional(),
        guestCount: z.number().int().min(1).max(20).default(2),
        openedByStaff: z.boolean().default(false),
      })
      .parse(req.body);

    let table;
    if (body.qrToken) {
      const qr = await prisma.qRToken.findUnique({
        where: { token: body.qrToken },
        include: { table: true, outlet: { include: { tenant: true } } },
      });
      if (!qr || !qr.isActive || qr.outlet.tenant.status === 'SUSPENDED') {
        throw new AppError('Invalid or disabled table QR code', 404, 'INVALID_QR');
      }
      table = qr.table;
    } else if (body.tableId) {
      table = await prisma.table.findUnique({ where: { id: body.tableId } });
      if (!table) throw new AppError('Table not found', 404, 'TABLE_NOT_FOUND');
    } else {
      throw new AppError('qrToken or tableId is required', 400, 'BAD_REQUEST');
    }

    // Check if table already has an active session — join it!
    let session = await prisma.diningSession.findFirst({
      where: { tableId: table.id, status: 'ACTIVE' },
    });

    if (!session) {
      session = await prisma.$transaction(async (tx) => {
        const created = await tx.diningSession.create({
          data: {
            tenantId: table.tenantId,
            outletId: table.outletId,
            tableId: table.id,
            sessionToken: `sess-${uuidv4()}`,
            customerName: body.customerName?.trim() || null,
            customerPhone: body.customerPhone.trim(),
            guestCount: body.guestCount,
            status: 'ACTIVE',
            openedByStaff: body.openedByStaff,
          },
        });

        await tx.bill.create({
          data: {
            tenantId: table.tenantId,
            outletId: table.outletId,
            sessionId: created.id,
            billNumber: `BILL-${Date.now().toString().slice(-6)}`,
            status: 'OPEN',
          },
        });

        await tx.table.update({
          where: { id: table.id },
          data: { status: 'OCCUPIED' },
        });

        return created;
      });

      emitOutletEvent(table.outletId, 'table.updated', { tableId: table.id, status: 'OCCUPIED' });
    }

    res.status(201).json({
      session: {
        id: session.id,
        sessionToken: session.sessionToken,
        tableId: session.tableId,
        outletId: session.outletId,
        tenantId: session.tenantId,
        status: session.status,
        guestCount: session.guestCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Get authoritative session state (orders, bill, service requests) for reconnect sync
router.get('/:id', requireStaffOrCustomerSession, async (req, res, next) => {
  try {
    const session = await prisma.diningSession.findUnique({
      where: { id: String(req.params.id) },
      include: {
        table: true,
        outlet: { include: { tenant: { select: { name: true, brandColor: true } } } },
        orders: {
          include: { items: true },
          orderBy: { createdAt: 'desc' },
        },
        bill: {
          include: { payments: { orderBy: { createdAt: 'desc' } }, receipt: true },
        },
        serviceRequests: { orderBy: { createdAt: 'desc' } },
        feedback: true,
      },
    });

    if (!session) throw new AppError('Session not found', 404, 'SESSION_NOT_FOUND');

    if (req.user) {
      assertTenantAccess(req.user, session.tenantId);
    } else if (req.diningSession && req.diningSession.id !== session.id) {
      throw new AppError('Session access denied', 403, 'FORBIDDEN');
    }

    // Never expose raw customer mobile number to other diners
    const safeSession = {
      ...session,
      customerPhone: session.customerPhone.replace(/(\+\d{2}|\d{2})\d{6}(\d{2})/, '$1******$2'),
    };

    res.json({ session: safeSession });
  } catch (err) {
    next(err);
  }
});

// Staff: close or reset a session
router.post('/:id/reset', requireAuth, requireRole('OWNER', 'MANAGER', 'WAITER', 'CASHIER'), async (req, res, next) => {
  try {
    const session = await prisma.diningSession.findUnique({
      where: { id: String(req.params.id) },
      include: { bill: true },
    });
    if (!session) throw new AppError('Session not found', 404, 'SESSION_NOT_FOUND');
    assertTenantAccess(req.user!, session.tenantId);

    if (session.bill && !['OPEN', 'PAID', 'CLOSED'].includes(session.bill.status) && session.bill.totalAmount > 0) {
      throw new AppError('Cannot reset session with unresolved payment pending', 400, 'UNRESOLVED_PAYMENT');
    }

    await prisma.$transaction(async (tx) => {
      await tx.diningSession.update({
        where: { id: session.id },
        data: { status: 'CLOSED', closedAt: new Date() },
      });
      if (session.bill && session.bill.status !== 'CLOSED') {
        await tx.bill.update({
          where: { id: session.bill.id },
          data: { status: 'CLOSED', closedAt: new Date() },
        });
      }
      await tx.table.update({
        where: { id: session.tableId },
        data: { status: 'AVAILABLE' },
      });
    });

    await recordAuditEvent({
      tenantId: session.tenantId,
      outletId: session.outletId,
      actorUserId: req.user!.userId,
      actorRole: req.user!.role,
      action: 'SESSION_RESET',
      entityType: 'DiningSession',
      entityId: session.id,
      reason: req.body?.reason || 'Staff reset table session',
    });

    emitSessionEvent(session.id, 'session.closed', { sessionId: session.id });
    emitOutletEvent(session.outletId, 'table.updated', { tableId: session.tableId, status: 'AVAILABLE' });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// FR-12: Service requests (call waiter, water, bill, etc.)
router.post('/:id/service-requests', requireStaffOrCustomerSession, async (req, res, next) => {
  try {
    const session = await prisma.diningSession.findUnique({
      where: { id: String(req.params.id) },
      include: { table: true },
    });
    if (!session || session.status !== 'ACTIVE') {
      throw new AppError('Active dining session required', 400, 'SESSION_CLOSED');
    }
    if (req.user) assertTenantAccess(req.user, session.tenantId);
    else if (req.diningSession?.id !== session.id) throw new AppError('Forbidden', 403, 'FORBIDDEN');

    const body = z
      .object({
        type: z.enum(['CALL_WAITER', 'WATER', 'CUTLERY', 'REQUEST_BILL', 'OTHER']),
        note: z.string().max(200).optional(),
      })
      .parse(req.body);

    // Cooldown / duplicate request prevention (60s window for same type)
    const recent = await prisma.serviceRequest.findFirst({
      where: {
        sessionId: session.id,
        type: body.type,
        status: { in: ['OPEN', 'ACKNOWLEDGED'] },
        createdAt: { gte: new Date(Date.now() - 60 * 1000) },
      },
      include: { session: { include: { table: true } } },
    });
    if (recent) {
      res.status(200).json({ serviceRequest: recent, deduplicated: true });
      return;
    }

    const request = await prisma.serviceRequest.create({
      data: {
        tenantId: session.tenantId,
        outletId: session.outletId,
        sessionId: session.id,
        type: body.type,
        note: body.note ?? null,
      },
      include: { session: { include: { table: true } } },
    });

    emitOutletEvent(session.outletId, 'service_request.created', request);
    emitSessionEvent(session.id, 'service_request.created', request);

    if (body.type === 'REQUEST_BILL') {
      await notifyRoles({
        tenantId: session.tenantId,
        outletId: session.outletId,
        roles: ['CASHIER', 'WAITER', 'OWNER'],
        category: 'BILLING',
        severity: 'URGENT',
        title: `Bill Requested — ${session.table.code}`,
        message: `Table ${session.table.code} requested their bill at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`,
        tableCode: session.table.code,
        actionTab: 'CASHIER',
      });
    } else {
      await notifyRoles({
        tenantId: session.tenantId,
        outletId: session.outletId,
        roles: ['WAITER', 'OWNER'],
        category: 'ASSISTANCE',
        severity: 'URGENT',
        title: `Call Waiter — ${session.table.code}`,
        message: `Table ${session.table.code} requested assistance (${body.type.replace('_', ' ').toLowerCase()}) at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`,
        tableCode: session.table.code,
        actionTab: 'WAITER',
      });
    }

    res.status(201).json({ serviceRequest: request });
  } catch (err) {
    next(err);
  }
});

router.patch('/service-requests/:reqId', requireAuth, async (req, res, next) => {
  try {
    const existing = await prisma.serviceRequest.findUnique({ where: { id: String(req.params.reqId) } });
    if (!existing) throw new AppError('Service request not found', 404, 'NOT_FOUND');
    assertTenantAccess(req.user!, existing.tenantId);

    const { status } = z.object({ status: z.enum(['ACKNOWLEDGED', 'RESOLVED']) }).parse(req.body);
    const updated = await prisma.serviceRequest.update({
      where: { id: existing.id },
      data: {
        status,
        resolvedAt: status === 'RESOLVED' ? new Date() : null,
      },
    });

    emitOutletEvent(existing.outletId, 'service_request.updated', updated);
    emitSessionEvent(existing.sessionId, 'service_request.updated', updated);

    res.json({ serviceRequest: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
