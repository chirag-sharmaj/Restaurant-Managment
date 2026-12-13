import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { emitOutletEvent } from '../lib/socket';
import { assertTenantAccess, requireAuth, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/error';

const router = Router();

// Public/Customer & Staff: fetch outlet menu
router.get('/:outletId', async (req, res, next) => {
  try {
    const outlet = await prisma.outlet.findUnique({
      where: { id: String(req.params.outletId) },
      include: {
        tenant: {
          select: {
            name: true,
            slug: true,
            tagline: true,
            brandColor: true,
            accentColor: true,
            surfaceColor: true,
            fontHeading: true,
            logoUrl: true,
            faviconUrl: true,
          },
        },
      },
    });
    if (!outlet) throw new AppError('Outlet not found', 404, 'OUTLET_NOT_FOUND');

    const categories = await prisma.menuCategory.findMany({
      where: { outletId: outlet.id, isActive: true },
      orderBy: { sortOrder: 'asc' },
      include: {
        items: {
          include: { modifiers: true },
          orderBy: { name: 'asc' },
        },
      },
    });

    res.json({
      outlet: {
        id: outlet.id,
        name: outlet.name,
        currency: outlet.currency,
        taxRatePct: outlet.taxRatePct,
        serviceChargePct: outlet.serviceChargePct,
        tenant: outlet.tenant,
      },
      categories,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:outletId/categories', requireAuth, requireRole('OWNER', 'MANAGER'), async (req, res, next) => {
  try {
    const outlet = await prisma.outlet.findUnique({ where: { id: String(req.params.outletId) } });
    if (!outlet) throw new AppError('Outlet not found', 404, 'OUTLET_NOT_FOUND');
    assertTenantAccess(req.user!, outlet.tenantId);

    const body = z.object({ name: z.string().min(2), description: z.string().optional(), sortOrder: z.number().int().default(0) }).parse(req.body);
    const category = await prisma.menuCategory.create({
      data: {
        tenantId: outlet.tenantId,
        outletId: outlet.id,
        name: body.name,
        description: body.description,
        sortOrder: body.sortOrder,
      },
    });
    emitOutletEvent(outlet.id, 'menu.updated', { outletId: outlet.id });
    res.status(201).json({ category });
  } catch (err) {
    next(err);
  }
});

router.post('/:outletId/items', requireAuth, requireRole('OWNER', 'MANAGER'), async (req, res, next) => {
  try {
    const outlet = await prisma.outlet.findUnique({ where: { id: String(req.params.outletId) } });
    if (!outlet) throw new AppError('Outlet not found', 404, 'OUTLET_NOT_FOUND');
    assertTenantAccess(req.user!, outlet.tenantId);

    const body = z
      .object({
        categoryId: z.string(),
        name: z.string().min(2),
        description: z.string().optional(),
        price: z.number().positive(),
        imageUrl: z.string().optional(),
        dietary: z.enum(['VEG', 'NON_VEG', 'VEGAN', 'GLUTEN_FREE']).default('VEG'),
        prepTimeMin: z.number().int().min(1).max(120).default(15),
        modifiers: z.array(z.object({ name: z.string(), priceDelta: z.number().default(0) })).optional(),
      })
      .parse(req.body);

    const item = await prisma.menuItem.create({
      data: {
        tenantId: outlet.tenantId,
        outletId: outlet.id,
        categoryId: body.categoryId,
        name: body.name,
        description: body.description,
        price: body.price,
        imageUrl: body.imageUrl || null,
        dietary: body.dietary,
        prepTimeMin: body.prepTimeMin,
        modifiers: body.modifiers
          ? {
              create: body.modifiers.map((m) => ({
                tenantId: outlet.tenantId,
                name: m.name,
                priceDelta: m.priceDelta,
              })),
            }
          : undefined,
      },
      include: { modifiers: true },
    });

    emitOutletEvent(outlet.id, 'menu.updated', { outletId: outlet.id });
    res.status(201).json({ item });
  } catch (err) {
    next(err);
  }
});

router.patch('/:outletId/items/:itemId', requireAuth, requireRole('OWNER', 'MANAGER', 'CHEF'), async (req, res, next) => {
  try {
    const outlet = await prisma.outlet.findUnique({ where: { id: String(req.params.outletId) } });
    if (!outlet) throw new AppError('Outlet not found', 404, 'OUTLET_NOT_FOUND');
    assertTenantAccess(req.user!, outlet.tenantId);

    const existing = await prisma.menuItem.findUnique({ where: { id: String(req.params.itemId) } });
    if (!existing || existing.outletId !== outlet.id) {
      throw new AppError('Menu item not found', 404, 'ITEM_NOT_FOUND');
    }

    const body = z
      .object({
        name: z.string().min(2).optional(),
        description: z.string().optional(),
        price: z.number().positive().optional(),
        dietary: z.enum(['VEG', 'NON_VEG', 'VEGAN', 'GLUTEN_FREE']).optional(),
        isAvailable: z.boolean().optional(),
        lowStock: z.boolean().optional(),
        prepTimeMin: z.number().int().min(1).max(120).optional(),
      })
      .parse(req.body);

    // Chefs can only toggle availability/lowStock
    if (req.user!.role === 'CHEF' && (body.price !== undefined || body.name !== undefined)) {
      throw new AppError('Chefs can only update item availability and stock alerts', 403, 'FORBIDDEN');
    }

    const item = await prisma.menuItem.update({
      where: { id: existing.id },
      data: body,
      include: { modifiers: true },
    });

    emitOutletEvent(outlet.id, 'menu.updated', { outletId: outlet.id, itemId: item.id });
    res.json({ item });
  } catch (err) {
    next(err);
  }
});

router.delete('/:outletId/items/:itemId', requireAuth, requireRole('OWNER', 'MANAGER'), async (req, res, next) => {
  try {
    const outlet = await prisma.outlet.findUnique({ where: { id: String(req.params.outletId) } });
    if (!outlet) throw new AppError('Outlet not found', 404, 'OUTLET_NOT_FOUND');
    assertTenantAccess(req.user!, outlet.tenantId);

    const existing = await prisma.menuItem.findUnique({ where: { id: String(req.params.itemId) } });
    if (!existing || existing.outletId !== outlet.id) {
      throw new AppError('Menu item not found', 404, 'ITEM_NOT_FOUND');
    }

    await prisma.menuItem.delete({ where: { id: existing.id } });
    emitOutletEvent(outlet.id, 'menu.updated', { outletId: outlet.id });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
