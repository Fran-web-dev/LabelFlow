import type { Prisma } from '@prisma/client';
import { prisma, type Tx } from './prisma';

export interface AuditEntry {
  organizationId: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  meta?: Prisma.InputJsonValue;
}

export const audit = async (entry: AuditEntry, tx: Tx = prisma): Promise<void> => {
  await tx.activityLog.create({
    data: {
      organizationId: entry.organizationId,
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      meta: entry.meta ?? {},
    },
  });
};
