import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/error';

export interface BillLineItem {
  orderItemId: string;
  orderNumber: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  modifiersTotal: number;
  lineTotal: number;
  status: string;
}

/**
 * Recomputes a session's OPEN bill from all non-rejected, non-cancelled order items.
 * If the bill is already FINALISED / PAYMENT_PENDING / PAID / CLOSED, it is locked and not mutated.
 */
export async function recalculateOpenBill(sessionId: string) {
  const session = await prisma.diningSession.findUnique({
    where: { id: sessionId },
    include: {
      outlet: true,
      bill: true,
      orders: {
        include: { items: true },
      },
    },
  });

  if (!session) throw new AppError('Session not found', 404, 'SESSION_NOT_FOUND');

  let bill = session.bill;
  if (!bill) {
    bill = await prisma.bill.create({
      data: {
        tenantId: session.tenantId,
        outletId: session.outletId,
        sessionId: session.id,
        billNumber: `BILL-${Date.now().toString().slice(-6)}`,
        status: 'OPEN',
      },
    });
  }

  // If bill is locked for payment or already paid/closed, return it as-is
  if (bill.status !== 'OPEN') {
    return bill;
  }

  let subtotal = 0;
  for (const order of session.orders) {
    if (order.status === 'REJECTED' || order.status === 'CANCELLED') continue;
    for (const item of order.items) {
      if (item.status === 'REJECTED' || item.status === 'CANCELLED') continue;
      const modifiers: Array<{ name: string; priceDelta: number }> = JSON.parse(item.modifiersJson || '[]');
      const modTotal = modifiers.reduce((acc, m) => acc + (m.priceDelta || 0), 0);
      subtotal += (item.unitPrice + modTotal) * item.quantity;
    }
  }

  subtotal = +subtotal.toFixed(2);
  const discountedBase = Math.max(0, subtotal - bill.discountAmount);
  const taxAmount = +((discountedBase * session.outlet.taxRatePct) / 100).toFixed(2);
  const serviceCharge = +((discountedBase * session.outlet.serviceChargePct) / 100).toFixed(2);
  const totalAmount = +(discountedBase + taxAmount + serviceCharge).toFixed(2);

  return prisma.bill.update({
    where: { id: bill.id },
    data: {
      subtotal,
      taxAmount,
      serviceCharge,
      totalAmount,
    },
  });
}

export async function getBillDetails(sessionId: string) {
  const bill = await recalculateOpenBill(sessionId);
  const session = await prisma.diningSession.findUnique({
    where: { id: sessionId },
    include: {
      table: true,
      outlet: true,
      orders: { include: { items: true }, orderBy: { createdAt: 'asc' } },
      bill: { include: { payments: { orderBy: { createdAt: 'desc' } }, receipt: true } },
    },
  });

  if (!session) throw new AppError('Session not found', 404, 'SESSION_NOT_FOUND');

  const lines: BillLineItem[] = [];
  for (const order of session.orders) {
    for (const item of order.items) {
      if (item.status === 'REJECTED' || item.status === 'CANCELLED') continue;
      const modifiers: Array<{ name: string; priceDelta: number }> = JSON.parse(item.modifiersJson || '[]');
      const modTotal = modifiers.reduce((acc, m) => acc + (m.priceDelta || 0), 0);
      lines.push({
        orderItemId: item.id,
        orderNumber: order.orderNumber,
        itemName: item.itemName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        modifiersTotal: modTotal,
        lineTotal: +((item.unitPrice + modTotal) * item.quantity).toFixed(2),
        status: item.status,
      });
    }
  }

  return {
    bill: session.bill ?? bill,
    lines,
    table: session.table,
    outlet: {
      id: session.outlet.id,
      name: session.outlet.name,
      address: session.outlet.address,
      gstNumber: session.outlet.gstNumber,
      taxRatePct: session.outlet.taxRatePct,
      serviceChargePct: session.outlet.serviceChargePct,
      currency: session.outlet.currency,
    },
  };
}
