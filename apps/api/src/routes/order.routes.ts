import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { emitOutletEvent, emitSessionEvent } from '../lib/socket';
import { assertTenantAccess, requireAuth, requireRole, requireStaffOrCustomerSession } from '../middleware/auth';
import { AppError } from '../middleware/error';
import { recordAuditEvent } from '../services/audit.service';
import { recalculateOpenBill } from '../services/billing.service';
import { syncOrderStatusFromItems } from '../services/order.service';
import { notifyCustomerSession, notifyRoles } from '../services/notification.service';

const router = Router();

const createOrderSchema = z.object({
  sessionId: z.string().optional(),
  idempotencyKey: z.string().min(4).optional(),
  notes: z.string().max(300).optional(),
  items: z
    .array(
      z.object({
        menuItemId: z.string(),
        quantity: z.number().int().min(1).max(50),
        modifierIds: z.array(z.string()).default([]),
        notes: z.string().max(150).optional(),
      }),
    )
    .min(1),
});

// FR-03 & FR-06: Submit customer order or staff-assisted order with server-side price validation & idempotency
router.post('/', requireStaffOrCustomerSession, async (req, res, next) => {
  try {
    const body = createOrderSchema.parse(req.body);
    const idempotencyKey =
      (req.headers['idempotency-key'] as string | undefined) || body.idempotencyKey || uuidv4();

    // Idempotency check: duplicate submissions return existing order without creating a second one
    const existingOrder = await prisma.order.findUnique({
      where: { idempotencyKey },
      include: { items: true, session: { include: { table: true } } },
    });
    if (existingOrder) {
      res.status(200).json({ order: existingOrder, deduplicated: true });
      return;
    }

    const sessionId = req.diningSession?.id || body.sessionId;
    if (!sessionId) throw new AppError('sessionId is required', 400, 'SESSION_REQUIRED');

    const session = await prisma.diningSession.findUnique({
      where: { id: sessionId },
      include: { bill: true, table: true },
    });
    if (!session) throw new AppError('Dining session not found', 404, 'SESSION_NOT_FOUND');

    if (req.user) {
      assertTenantAccess(req.user, session.tenantId);
    } else if (req.diningSession?.id !== session.id) {
      throw new AppError('Forbidden', 403, 'FORBIDDEN');
    }

    if (session.status !== 'ACTIVE') {
      throw new AppError('This dining session is closed. Ordering is no longer permitted.', 400, 'SESSION_CLOSED');
    }

    if (session.bill && session.bill.status !== 'OPEN') {
      throw new AppError('Bill is locked for payment. Ask staff to reopen if needed.', 400, 'BILL_LOCKED');
    }

    // Fetch authoritative menu items from DB (scoped to same outlet)
    const menuItemIds = body.items.map((i) => i.menuItemId);
    const menuItems = await prisma.menuItem.findMany({
      where: { id: { in: menuItemIds }, outletId: session.outletId },
      include: { modifiers: true },
    });
    const menuMap = new Map(menuItems.map((m) => [m.id, m]));

    const orderItemsData = body.items.map((reqItem) => {
      const dbItem = menuMap.get(reqItem.menuItemId);
      if (!dbItem) {
        throw new AppError(`Menu item ${reqItem.menuItemId} does not belong to this outlet`, 400, 'INVALID_ITEM');
      }
      if (!dbItem.isAvailable) {
        throw new AppError(`"${dbItem.name}" is currently out of stock`, 409, 'ITEM_UNAVAILABLE');
      }

      const selectedMods = dbItem.modifiers.filter((m) => reqItem.modifierIds.includes(m.id));
      return {
        tenantId: session.tenantId,
        menuItemId: dbItem.id,
        itemName: dbItem.name,
        unitPrice: dbItem.price, // Server-side snapshot price
        quantity: reqItem.quantity,
        modifiersJson: JSON.stringify(selectedMods.map((m) => ({ name: m.name, priceDelta: m.priceDelta }))),
        notes: reqItem.notes ?? null,
        status: 'SUBMITTED',
      };
    });

    const orderNumber = `ORD-${Math.floor(1000 + Math.random() * 9000)}`;

    const order = await prisma.order.create({
      data: {
        tenantId: session.tenantId,
        outletId: session.outletId,
        sessionId: session.id,
        orderNumber,
        idempotencyKey,
        status: 'SUBMITTED',
        notes: body.notes ?? null,
        placedByStaffId: req.user?.userId ?? null,
        items: { create: orderItemsData },
      },
      include: {
        items: true,
        session: { include: { table: true } },
      },
    });

    await recalculateOpenBill(session.id);

    emitOutletEvent(session.outletId, 'order.created', order);
    emitSessionEvent(session.id, 'order.created', order);

    await notifyRoles({
      tenantId: session.tenantId,
      outletId: session.outletId,
      roles: ['CHEF', 'CASHIER', 'OWNER'],
      category: 'ORDER',
      severity: 'URGENT',
      title: `New Order ${order.orderNumber} (${session.table.code})`,
      message: `${order.items.length} item(s): ${order.items.map((i) => `${i.quantity}x ${i.itemName}`).join(', ')}`,
      orderId: order.id,
      tableCode: session.table.code,
      actionTab: 'KITCHEN',
      dedupePrefix: `ord-created-${order.id}`,
    });

    await notifyCustomerSession({
      tenantId: session.tenantId,
      outletId: session.outletId,
      sessionId: session.id,
      category: 'ORDER',
      severity: 'SUCCESS',
      title: `Order ${order.orderNumber} Confirmed`,
      message: `Sent ${order.items.length} item(s) to the kitchen for Table ${session.table.code}.`,
      orderId: order.id,
      tableCode: session.table.code,
      actionTab: 'ORDERS',
      dedupeKey: `cust-ord-created-${order.id}`,
    });

    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
});

// FR-04 & FR-06: Update whole order status (KDS / Waiter / Manager)
router.patch('/:id/status', requireAuth, async (req, res, next) => {
  try {
    const existing = await prisma.order.findUnique({
      where: { id: String(req.params.id) },
      include: { items: true },
    });
    if (!existing) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    assertTenantAccess(req.user!, existing.tenantId);

    const body = z
      .object({
        status: z.enum(['ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'REJECTED', 'CANCELLED']),
        reason: z.string().max(250).optional(),
      })
      .parse(req.body);

    if ((body.status === 'REJECTED' || body.status === 'CANCELLED') && !body.reason) {
      throw new AppError('Reason is required when rejecting or cancelling an order', 400, 'REASON_REQUIRED');
    }

    // Cancellation after acceptance requires OWNER or MANAGER approval
    if (body.status === 'CANCELLED' && existing.status !== 'SUBMITTED') {
      if (!['OWNER', 'MANAGER'].includes(req.user!.role)) {
        throw new AppError('Cancellation after acceptance requires Manager or Owner approval', 403, 'APPROVAL_REQUIRED');
      }
    }

    const now = new Date();
    const updateData: Record<string, unknown> = { status: body.status };
    if (body.status === 'ACCEPTED') updateData.acceptedAt = now;
    if (body.status === 'READY') updateData.readyAt = now;
    if (body.status === 'SERVED') updateData.servedAt = now;
    if (body.status === 'REJECTED' || body.status === 'CANCELLED') {
      updateData.rejectReason = body.reason;
      updateData.cancelledAt = now;
    }

    await prisma.$transaction([
      prisma.order.update({ where: { id: existing.id }, data: updateData }),
      prisma.orderItem.updateMany({
        where: {
          orderId: existing.id,
          status: { notIn: ['REJECTED', 'CANCELLED'] },
        },
        data: {
          status: body.status,
          rejectReason: body.status === 'REJECTED' || body.status === 'CANCELLED' ? body.reason : undefined,
        },
      }),
    ]);

    if (body.status === 'REJECTED' || body.status === 'CANCELLED') {
      await recalculateOpenBill(existing.sessionId);
      await recordAuditEvent({
        tenantId: existing.tenantId,
        outletId: existing.outletId,
        actorUserId: req.user!.userId,
        actorRole: req.user!.role,
        action: `ORDER_${body.status}`,
        entityType: 'Order',
        entityId: existing.id,
        reason: body.reason,
      });
    }

    const updated = await prisma.order.findUnique({
      where: { id: existing.id },
      include: { items: true, session: { include: { table: true } } },
    });

    emitOutletEvent(existing.outletId, 'order.status_changed', updated);
    emitSessionEvent(existing.sessionId, 'order.status_changed', updated);

    if (updated) {
      const tbl = updated.session.table.code;
      if (body.status === 'ACCEPTED') {
        await notifyCustomerSession({
          tenantId: existing.tenantId,
          outletId: existing.outletId,
          sessionId: existing.sessionId,
          category: 'KITCHEN',
          title: `${updated.orderNumber} Accepted`,
          message: 'The kitchen has accepted your order.',
          orderId: updated.id,
          tableCode: tbl,
          actionTab: 'ORDERS',
        });
      } else if (body.status === 'PREPARING') {
        await notifyCustomerSession({
          tenantId: existing.tenantId,
          outletId: existing.outletId,
          sessionId: existing.sessionId,
          category: 'KITCHEN',
          title: `${updated.orderNumber} Preparing`,
          message: 'Your food is now being prepared.',
          orderId: updated.id,
          tableCode: tbl,
          actionTab: 'ORDERS',
        });
      } else if (body.status === 'READY') {
        await notifyRoles({
          tenantId: existing.tenantId,
          outletId: existing.outletId,
          roles: ['WAITER', 'OWNER'],
          category: 'WAITER',
          severity: 'URGENT',
          title: `Food Ready — ${tbl} (${updated.orderNumber})`,
          message: updated.items.map((i) => `${i.quantity}x ${i.itemName}`).join(', '),
          orderId: updated.id,
          tableCode: tbl,
          actionTab: 'WAITER',
        });
        await notifyCustomerSession({
          tenantId: existing.tenantId,
          outletId: existing.outletId,
          sessionId: existing.sessionId,
          category: 'KITCHEN',
          severity: 'SUCCESS',
          title: `${updated.orderNumber} Ready`,
          message: 'Your order is ready and will be served shortly.',
          orderId: updated.id,
          tableCode: tbl,
          actionTab: 'ORDERS',
        });
      } else if (body.status === 'SERVED') {
        await notifyRoles({
          tenantId: existing.tenantId,
          outletId: existing.outletId,
          roles: ['CASHIER', 'OWNER'],
          category: 'BILLING',
          title: `${updated.orderNumber} Served (${tbl})`,
          message: `Table ${tbl} order has been served.`,
          orderId: updated.id,
          tableCode: tbl,
          actionTab: 'CASHIER',
        });
        await notifyCustomerSession({
          tenantId: existing.tenantId,
          outletId: existing.outletId,
          sessionId: existing.sessionId,
          category: 'ORDER',
          severity: 'SUCCESS',
          title: `${updated.orderNumber} Served`,
          message: 'Enjoy your meal! You can view your bill anytime.',
          orderId: updated.id,
          tableCode: tbl,
          actionTab: 'BILL',
        });
      } else if (body.status === 'REJECTED' || body.status === 'CANCELLED') {
        await notifyRoles({
          tenantId: existing.tenantId,
          outletId: existing.outletId,
          roles: ['CHEF', 'WAITER', 'CASHIER', 'OWNER'],
          category: 'ORDER',
          severity: 'URGENT',
          title: `${updated.orderNumber} ${body.status} (${tbl})`,
          message: body.reason || 'Order status updated.',
          orderId: updated.id,
          tableCode: tbl,
          actionTab: 'KITCHEN',
        });
        await notifyCustomerSession({
          tenantId: existing.tenantId,
          outletId: existing.outletId,
          sessionId: existing.sessionId,
          category: 'ORDER',
          severity: 'ERROR',
          title: `${updated.orderNumber} ${body.status}`,
          message: body.reason || 'Your order was updated by restaurant staff.',
          orderId: updated.id,
          tableCode: tbl,
          actionTab: 'ORDERS',
        });
      }
    }

    res.json({ order: updated });
  } catch (err) {
    next(err);
  }
});

// Individual item status update (derives parent Order status)
router.patch('/:id/items/:itemId', requireAuth, requireRole('CHEF', 'WAITER', 'MANAGER', 'OWNER'), async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({ where: { id: String(req.params.id) } });
    if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    assertTenantAccess(req.user!, order.tenantId);

    const body = z
      .object({
        status: z.enum(['ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'REJECTED', 'CANCELLED']),
        reason: z.string().max(250).optional(),
      })
      .parse(req.body);

    if ((body.status === 'REJECTED' || body.status === 'CANCELLED') && !body.reason) {
      throw new AppError('Reason is required when rejecting or cancelling an item', 400, 'REASON_REQUIRED');
    }

    await prisma.orderItem.update({
      where: { id: String(req.params.itemId) },
      data: { status: body.status, rejectReason: body.reason ?? null },
    });

    const updatedOrder = await syncOrderStatusFromItems(order.id);
    if (body.status === 'REJECTED' || body.status === 'CANCELLED') {
      await recalculateOpenBill(order.sessionId);
      await recordAuditEvent({
        tenantId: order.tenantId,
        outletId: order.outletId,
        actorUserId: req.user!.userId,
        actorRole: req.user!.role,
        action: `ORDER_ITEM_${body.status}`,
        entityType: 'OrderItem',
        entityId: String(req.params.itemId),
        reason: body.reason,
      });
    }

    emitOutletEvent(order.outletId, 'order.status_changed', updatedOrder);
    emitSessionEvent(order.sessionId, 'order.status_changed', updatedOrder);

    if (body.status === 'READY') {
      const readyItem = updatedOrder.items.find((i) => i.id === String(req.params.itemId));
      const tbl = updatedOrder.session.table.code;
      await notifyRoles({
        tenantId: order.tenantId,
        outletId: order.outletId,
        roles: ['WAITER', 'OWNER'],
        category: 'WAITER',
        severity: 'URGENT',
        title: `Item Ready — ${tbl} (${updatedOrder.orderNumber})`,
        message: readyItem ? `${readyItem.quantity}x ${readyItem.itemName} is ready to serve.` : 'Dish ready to serve.',
        orderId: updatedOrder.id,
        tableCode: tbl,
        actionTab: 'WAITER',
      });
      await notifyCustomerSession({
        tenantId: order.tenantId,
        outletId: order.outletId,
        sessionId: order.sessionId,
        category: 'KITCHEN',
        severity: 'SUCCESS',
        title: readyItem ? `${readyItem.itemName} Ready` : 'Dish Ready',
        message: 'Your dish is ready and will be served shortly.',
        orderId: updatedOrder.id,
        tableCode: tbl,
        actionTab: 'ORDERS',
      });
    }

    res.json({ order: updatedOrder });
  } catch (err) {
    next(err);
  }
});

export default router;
