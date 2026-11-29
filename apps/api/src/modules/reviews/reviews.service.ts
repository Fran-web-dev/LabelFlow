import type { ReviewDto } from '@labelflow/shared';
import type { Prisma } from '@prisma/client';
import { audit } from '../../lib/audit';
import { conflict, forbidden } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import type { Ctx } from '../../middleware/auth';
import { getTaskRow } from '../tasks/tasks.service';
import { taskInclude, toTaskDto } from '../tasks/tasks.mapper';

const reviewInclude = { reviewer: { select: { id: true, name: true } } } satisfies Prisma.ReviewInclude;

const toDto = (r: Prisma.ReviewGetPayload<{ include: typeof reviewInclude }>): ReviewDto => ({
  id: r.id,
  taskId: r.taskId,
  decision: r.decision,
  comment: r.comment,
  reviewer: r.reviewer,
  reviewSeconds: r.reviewSeconds,
  createdAt: r.createdAt.toISOString(),
});

export const listTaskReviews = async (taskId: string) =>
  (await prisma.review.findMany({ where: { taskId }, include: reviewInclude, orderBy: { createdAt: 'desc' } })).map(toDto);

export const reviewQueue = async (c: Ctx, f: { page: number; pageSize: number; datasetId?: string; state: 'pending' | 'done' }) => {
  const where: Prisma.AnnotationTaskWhereInput = {
    organizationId: c.orgId,
    dataset: { deletedAt: null },
    item: { deletedAt: null },
    ...(f.datasetId ? { datasetId: f.datasetId } : {}),
    status: f.state === 'pending' ? 'SUBMITTED' : { in: ['APPROVED', 'REJECTED'] },
  };
  const [total, rows] = await Promise.all([
    prisma.annotationTask.count({ where }),
    prisma.annotationTask.findMany({
      where,
      include: taskInclude,
      orderBy: f.state === 'pending' ? [{ submittedAt: 'asc' }, { id: 'asc' }] : [{ updatedAt: 'desc' }, { id: 'asc' }],
      skip: (f.page - 1) * f.pageSize,
      take: f.pageSize,
    }),
  ]);
  return { data: rows.map(toTaskDto), total };
};

const decide = async (c: Ctx, taskId: string, decision: 'APPROVED' | 'REJECTED', comment: string) => {
  const t = await getTaskRow(c.orgId, taskId);
  if (t.status !== 'SUBMITTED') throw conflict('Only submitted tasks can be reviewed');
  if (t.assigneeId === c.userId && c.role !== 'ADMIN') throw forbidden('You cannot review your own work');
  const reviewSeconds = t.submittedAt ? Math.max(0, Math.round((Date.now() - t.submittedAt.getTime()) / 1000)) : null;
  await prisma.$transaction(async (tx) => {
    const r = await tx.annotationTask.updateMany({ where: { id: taskId, status: 'SUBMITTED' }, data: { status: decision } });
    if (r.count === 0) throw conflict('This task was already reviewed');
    await tx.review.create({ data: { taskId, reviewerId: c.userId, decision, comment, reviewSeconds } });
    await tx.datasetItem.update({ where: { id: t.itemId }, data: { status: decision } });
    await audit(
      { organizationId: c.orgId, actorId: c.userId, action: decision === 'APPROVED' ? 'review.approved' : 'review.rejected', entityType: 'task', entityId: taskId, meta: { comment } },
      tx,
    );
  });
  return toTaskDto(await getTaskRow(c.orgId, taskId));
};

export const approve = (c: Ctx, taskId: string, comment = '') => decide(c, taskId, 'APPROVED', comment);
export const reject = (c: Ctx, taskId: string, comment: string) => decide(c, taskId, 'REJECTED', comment);
