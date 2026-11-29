import { Router } from 'express';
import { paginationSchema, type ActivityDto } from '@labelflow/shared';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { handler, paginate, parse } from '../../lib/http';
import { prisma } from '../../lib/prisma';
import { ctx, requirePermission } from '../../middleware/auth';

const include = { actor: { select: { id: true, name: true } } } satisfies Prisma.ActivityLogInclude;
const toDto = (a: Prisma.ActivityLogGetPayload<{ include: typeof include }>): ActivityDto => ({
  id: a.id,
  action: a.action,
  entityType: a.entityType,
  entityId: a.entityId,
  actor: a.actor,
  meta: (a.meta ?? {}) as Record<string, unknown>,
  createdAt: a.createdAt.toISOString(),
});

export const activityRouter = Router();

activityRouter.get(
  '/',
  requirePermission('activity:read'),
  handler(async (req) => {
    const q = parse(paginationSchema.extend({ action: z.string().max(60).optional() }), req.query);
    const c = ctx(req);
    const where: Prisma.ActivityLogWhereInput = { organizationId: c.orgId, ...(q.action ? { action: { startsWith: q.action } } : {}) };
    const [total, rows] = await Promise.all([
      prisma.activityLog.count({ where }),
      prisma.activityLog.findMany({ where, include, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    ]);
    return paginate(rows.map(toDto), total, q.page, q.pageSize);
  }),
);

/** Events that concern the current user: assignments to them and reviews of their work. */
activityRouter.get(
  '/notifications',
  handler(async (req) => {
    const c = ctx(req);
    const myTasks = await prisma.annotationTask.findMany({ where: { organizationId: c.orgId, assigneeId: c.userId }, select: { id: true } });
    const rows = await prisma.activityLog.findMany({
      where: {
        organizationId: c.orgId,
        actorId: { not: c.userId },
        OR: [
          { action: 'task.assigned', meta: { path: ['to'], equals: c.userId } },
          { action: { in: ['review.approved', 'review.rejected'] }, entityId: { in: myTasks.map((t) => t.id) } },
          ...(c.role === 'REVIEWER' || c.role === 'ADMIN' || c.role === 'PROJECT_MANAGER' ? [{ action: 'task.submitted' }] : []),
        ],
      },
      include,
      orderBy: { createdAt: 'desc' },
      take: 15,
    });
    return rows.map(toDto);
  }),
);
