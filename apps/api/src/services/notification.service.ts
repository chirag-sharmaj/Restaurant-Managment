import { prisma } from '../lib/prisma';
import { emitRoleEvent, emitSessionEvent } from '../lib/socket';

export interface RoleNotificationPayload {
  tenantId: string;
  outletId: string;
  roles: Array<'CHEF' | 'WAITER' | 'CASHIER' | 'OWNER' | 'MANAGER'>;
  category: 'ORDER' | 'KITCHEN' | 'WAITER' | 'BILLING' | 'PAYMENT' | 'ASSISTANCE';
  severity?: 'INFO' | 'URGENT' | 'SUCCESS' | 'ERROR';
  title: string;
  message: string;
  orderId?: string;
  tableCode?: string;
  actionTab?: 'KITCHEN' | 'WAITER' | 'CASHIER' | 'OWNER';
  dedupePrefix?: string;
}

export async function notifyRoles(input: RoleNotificationPayload): Promise<void> {
  try {
    for (const role of input.roles) {
      const dedupeKey = input.dedupePrefix ? `${input.dedupePrefix}:${role}` : undefined;
      if (dedupeKey) {
        const existing = await prisma.notification.findUnique({ where: { dedupeKey } });
        if (existing) continue;
      }

      const notif = await prisma.notification.create({
        data: {
          tenantId: input.tenantId,
          outletId: input.outletId,
          targetRole: role,
          category: input.category,
          severity: input.severity ?? 'INFO',
          title: input.title,
          message: input.message,
          orderId: input.orderId ?? null,
          tableCode: input.tableCode ?? null,
          actionTab: input.actionTab ?? null,
          dedupeKey: dedupeKey ?? null,
        },
      });

      emitRoleEvent(input.outletId, role, 'notification.new', notif);
    }
  } catch (err) {
    console.error('Non-blocking role notification error:', err);
  }
}

export interface CustomerNotificationPayload {
  tenantId: string;
  outletId: string;
  sessionId: string;
  category: 'ORDER' | 'KITCHEN' | 'WAITER' | 'BILLING' | 'PAYMENT' | 'ASSISTANCE';
  severity?: 'INFO' | 'URGENT' | 'SUCCESS' | 'ERROR';
  title: string;
  message: string;
  orderId?: string;
  tableCode?: string;
  actionTab?: 'ORDERS' | 'BILL';
  dedupeKey?: string;
}

export async function notifyCustomerSession(input: CustomerNotificationPayload): Promise<void> {
  try {
    if (input.dedupeKey) {
      const existing = await prisma.notification.findUnique({ where: { dedupeKey: input.dedupeKey } });
      if (existing) return;
    }

    const notif = await prisma.notification.create({
      data: {
        tenantId: input.tenantId,
        outletId: input.outletId,
        targetRole: 'CUSTOMER',
        sessionId: input.sessionId,
        category: input.category,
        severity: input.severity ?? 'INFO',
        title: input.title,
        message: input.message,
        orderId: input.orderId ?? null,
        tableCode: input.tableCode ?? null,
        actionTab: input.actionTab ?? 'ORDERS',
        dedupeKey: input.dedupeKey ?? null,
      },
    });

    emitSessionEvent(input.sessionId, 'notification.new', notif);
  } catch (err) {
    console.error('Non-blocking customer notification error:', err);
  }
}
