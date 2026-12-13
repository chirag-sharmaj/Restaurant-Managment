import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireStaffOrCustomerSession } from '../middleware/auth';
import { AppError } from '../middleware/error';

const router = Router();

// FR-11: Post-service feedback
router.post('/', requireStaffOrCustomerSession, async (req, res, next) => {
  try {
    const body = z
      .object({
        sessionId: z.string().optional(),
        rating: z.number().int().min(1).max(5),
        comment: z.string().max(500).optional(),
      })
      .parse(req.body);

    const sessionId = req.diningSession?.id || body.sessionId;
    if (!sessionId) throw new AppError('sessionId required', 400, 'SESSION_REQUIRED');

    const session = await prisma.diningSession.findUnique({ where: { id: sessionId } });
    if (!session) throw new AppError('Session not found', 404, 'SESSION_NOT_FOUND');

    const feedback = await prisma.feedback.upsert({
      where: { sessionId: session.id },
      update: { rating: body.rating, comment: body.comment ?? null },
      create: {
        tenantId: session.tenantId,
        outletId: session.outletId,
        sessionId: session.id,
        rating: body.rating,
        comment: body.comment ?? null,
      },
    });

    res.status(201).json({ feedback });
  } catch (err) {
    next(err);
  }
});

export default router;
