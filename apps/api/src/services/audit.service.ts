import { prisma } from '../lib/prisma';

export interface AuditInput {
  tenantId?: string | null;
  outletId?: string | null;
  actorUserId?: string | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  reason?: string;
  metadata?: Record<string, unknown>;
}

export async function recordAuditEvent(input: AuditInput): Promise<void> {
  await prisma.auditEvent.create({
    data: {
      tenantId: input.tenantId ?? null,
      outletId: input.outletId ?? null,
      actorUserId: input.actorUserId ?? null,
      actorRole: input.actorRole,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      reason: input.reason ?? null,
      metadata: input.metadata ? JSON.stringify(input.metadata) : null,
    },
  });
}
