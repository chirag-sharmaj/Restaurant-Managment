import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { AppError } from './error';

export type StaffRole = 'OWNER' | 'MANAGER' | 'CHEF' | 'WAITER' | 'CASHIER';

export interface AuthUser {
  userId: string;
  email: string;
  name: string;
  role: StaffRole;
  tenantId: string | null;
  outletId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      diningSession?: {
        id: string;
        tenantId: string;
        outletId: string;
        tableId: string;
        status: string;
      };
    }
  }
}

export function signAuthToken(user: AuthUser): string {
  return jwt.sign(user, env.JWT_SECRET, { expiresIn: '12h' });
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    return;
  }
  const token = header.slice(7);
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as AuthUser;
    req.user = decoded;
    next();
  } catch {
    next(new AppError('Invalid or expired token', 401, 'INVALID_TOKEN'));
  }
}

export function requireRole(...roles: StaffRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new AppError('Insufficient permissions for this action', 403, 'FORBIDDEN'));
      return;
    }
    next();
  };
}

export function assertTenantAccess(user: AuthUser, resourceTenantId: string): void {
  if (!user.tenantId || user.tenantId !== resourceTenantId) {
    throw new AppError('Access denied for this restaurant', 403, 'TENANT_ISOLATION_VIOLATION');
  }
}

export async function requireCustomerSession(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const sessionToken = req.headers['x-session-token'] as string | undefined;
    if (!sessionToken) {
      throw new AppError('Dining session token required', 401, 'SESSION_REQUIRED');
    }
    const session = await prisma.diningSession.findUnique({
      where: { sessionToken },
      select: { id: true, tenantId: true, outletId: true, tableId: true, status: true },
    });
    if (!session) {
      throw new AppError('Invalid dining session', 404, 'SESSION_NOT_FOUND');
    }
    req.diningSession = session;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Allows either a valid staff JWT (scoped to tenant) OR a valid customer x-session-token.
 */
export async function requireStaffOrCustomerSession(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    try {
      const decoded = jwt.verify(header.slice(7), env.JWT_SECRET) as AuthUser;
      req.user = decoded;
      next();
      return;
    } catch {
      next(new AppError('Invalid or expired token', 401, 'INVALID_TOKEN'));
      return;
    }
  }
  await requireCustomerSession(req, _res, next);
}
