import { prisma } from '../lib/prisma';

export const VALID_ORDER_STATUSES = [
  'SUBMITTED',
  'ACCEPTED',
  'PREPARING',
  'READY',
  'SERVED',
  'REJECTED',
  'CANCELLED',
] as const;

export type OrderStatus = (typeof VALID_ORDER_STATUSES)[number];

/**
 * Derives the parent Order status from its individual OrderItem statuses.
 */
export function deriveOrderStatusFromItems(itemStatuses: string[]): OrderStatus {
  if (itemStatuses.length === 0) return 'CANCELLED';

  const active = itemStatuses.filter((s) => s !== 'REJECTED' && s !== 'CANCELLED');
  if (active.length === 0) {
    return itemStatuses.every((s) => s === 'REJECTED') ? 'REJECTED' : 'CANCELLED';
  }

  if (active.every((s) => s === 'SERVED')) return 'SERVED';
  if (active.every((s) => s === 'READY' || s === 'SERVED')) return 'READY';
  if (active.some((s) => s === 'PREPARING' || s === 'READY' || s === 'SERVED')) return 'PREPARING';
  if (active.every((s) => s === 'ACCEPTED')) return 'ACCEPTED';
  if (active.some((s) => s === 'ACCEPTED')) return 'ACCEPTED';
  return 'SUBMITTED';
}

export async function syncOrderStatusFromItems(orderId: string) {
  const items = await prisma.orderItem.findMany({
    where: { orderId },
    select: { status: true },
  });
  const derived = deriveOrderStatusFromItems(items.map((i) => i.status));

  const now = new Date();
  const data: Record<string, unknown> = { status: derived };
  if (derived === 'ACCEPTED') data.acceptedAt = now;
  if (derived === 'READY') data.readyAt = now;
  if (derived === 'SERVED') data.servedAt = now;
  if (derived === 'CANCELLED') data.cancelledAt = now;

  return prisma.order.update({
    where: { id: orderId },
    data,
    include: {
      items: true,
      session: { include: { table: true } },
    },
  });
}
