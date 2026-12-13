import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { assertTenantAccess, requireAuth, requireCustomerSession } from '../middleware/auth';
import { AppError } from '../middleware/error';

const router = Router();

// Staff: get role-scoped notifications for current outlet
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const outletId = req.user!.outletId;
    if (!outletId) {
      res.json({ notifications: [], unreadCount: 0 });
      return;
    }

    const notifications = await prisma.notification.findMany({
      where: {
        outletId,
        targetRole: req.user!.role,
      },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });

    const unreadCount = notifications.filter((n) => !n.isRead).length;
    res.json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
});

// Customer: get session-isolated notifications
router.get('/session/:sessionId', requireCustomerSession, async (req, res, next) => {
  try {
    const sessionId = String(req.params.sessionId);
    if (req.diningSession!.id !== sessionId) {
      throw new AppError('Unauthorized access to another table session notifications', 403, 'FORBIDDEN');
    }

    const notifications = await prisma.notification.findMany({
      where: {
        sessionId,
        targetRole: 'CUSTOMER',
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    res.json({ notifications });
  } catch (err) {
    next(err);
  }
});

router.patch('/read-all', requireAuth, async (req, res, next) => {
  try {
    if (!req.user!.outletId) {
      res.json({ updated: 0 });
      return;
    }

    const result = await prisma.notification.updateMany({
      where: {
        outletId: req.user!.outletId,
        targetRole: req.user!.role,
        isRead: false,
      },
      data: { isRead: true },
    });

    res.json({ updated: result.count });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/read', requireAuth, async (req, res, next) => {
  try {
    const existing = await prisma.notification.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw new AppError('Notification not found', 404, 'NOT_FOUND');
    assertTenantAccess(req.user!, existing.tenantId);

    const updated = await prisma.notification.update({
      where: { id: existing.id },
      data: { isRead: true },
    });
    res.json({ notification: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
