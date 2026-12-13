import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, signAuthToken, StaffRole } from '../middleware/auth';
import { AppError } from '../middleware/error';
import { recordAuditEvent } from '../services/audit.service';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      include: { tenant: true, outlet: true },
    });

    if (!user || !user.isActive || user.role === 'PLATFORM_ADMIN') {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    if (user.tenant && user.tenant.status === 'SUSPENDED') {
      throw new AppError('Restaurant account is suspended. Contact platform support.', 403, 'TENANT_SUSPENDED');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const payload = {
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role as StaffRole,
      tenantId: user.tenantId,
      outletId: user.outletId,
    };

    const token = signAuthToken(payload);

    await recordAuditEvent({
      tenantId: user.tenantId,
      outletId: user.outletId,
      actorUserId: user.id,
      actorRole: user.role,
      action: 'STAFF_LOGIN',
      entityType: 'User',
      entityId: user.id,
    });

    res.json({
      token,
      user: {
        ...payload,
        tenantName: user.tenant?.name ?? 'Shiivaaye Snack Hub',
        outletName: user.outlet?.name ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        tenantId: true,
        outletId: true,
        tenant: { select: { name: true, slug: true, brandColor: true, status: true } },
        outlet: { select: { name: true, address: true, currency: true, taxRatePct: true, serviceChargePct: true } },
      },
    });
    if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

export default router;
