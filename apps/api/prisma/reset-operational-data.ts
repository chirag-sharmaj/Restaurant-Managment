import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function snapshotCounts(label: string) {
  const [tenants, outlets, users, tables, qrTokens, categories, items, sessions, orders, orderItems, bills, payments, receipts, feedbacks, serviceRequests, auditEvents] =
    await Promise.all([
      prisma.tenant.count(),
      prisma.outlet.count(),
      prisma.user.count(),
      prisma.table.count(),
      prisma.qRToken.count(),
      prisma.menuCategory.count(),
      prisma.menuItem.count(),
      prisma.diningSession.count(),
      prisma.order.count(),
      prisma.orderItem.count(),
      prisma.bill.count(),
      prisma.payment.count(),
      prisma.receipt.count(),
      prisma.feedback.count(),
      prisma.serviceRequest.count(),
      prisma.auditEvent.count(),
    ]);

  console.log(`\n=== ${label} ===`);
  console.log({
    tenants,
    outlets,
    users,
    tables,
    qrTokens,
    categories,
    items,
    sessions,
    orders,
    orderItems,
    bills,
    payments,
    receipts,
    feedbacks,
    serviceRequests,
    auditEvents,
  });
}

async function main() {
  await snapshotCounts('BEFORE RESET');

  await prisma.$transaction(async (tx) => {
    // 1. Delete all transactional / operational records in dependency order
    await tx.notification.deleteMany();
    await tx.auditEvent.deleteMany();
    await tx.feedback.deleteMany();
    await tx.receipt.deleteMany();
    await tx.payment.deleteMany();
    await tx.bill.deleteMany();
    await tx.serviceRequest.deleteMany();
    await tx.orderItem.deleteMany();
    await tx.order.deleteMany();
    await tx.diningSession.deleteMany();

    // 2. Remove obsolete Super Admin accounts
    await tx.user.deleteMany({ where: { role: 'PLATFORM_ADMIN' } });

    // 3. Remove outdated multi-tenant demo restaurants (keep Shiivaaye Snack Hub exclusively)
    await tx.tenant.deleteMany({
      where: { slug: { not: 'shiivaaye-snack-hub' } },
    });

    // 4. Reset all Shiivaaye Snack Hub tables to AVAILABLE
    await tx.table.updateMany({
      data: { status: 'AVAILABLE' },
    });
  });

  await snapshotCounts('AFTER RESET');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
