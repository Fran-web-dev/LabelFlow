import type { TaskDto } from '@labelflow/shared';
import type { Prisma } from '@prisma/client';
import { env } from '../../config/env';

export const taskInclude = {
  dataset: { select: { id: true, name: true, dataType: true, taskType: true } },
  item: { select: { id: true, fileName: true } },
  assignee: { select: { id: true, name: true } },
  lockedBy: { select: { id: true, name: true } },
  reviews: { orderBy: { createdAt: 'desc' }, take: 1, include: { reviewer: { select: { name: true } } } },
} satisfies Prisma.AnnotationTaskInclude;

export type TaskRow = Prisma.AnnotationTaskGetPayload<{ include: typeof taskInclude }>;

export const lockExpiry = (lockedAt: Date | null): Date | null =>
  lockedAt ? new Date(lockedAt.getTime() + env.TASK_LOCK_MINUTES * 60_000) : null;

export const isLockActive = (t: { lockedById: string | null; lockedAt: Date | null }): boolean => {
  const exp = lockExpiry(t.lockedAt);
  return !!t.lockedById && !!exp && exp > new Date();
};

export const toTaskDto = (t: TaskRow): TaskDto => {
  const last = t.reviews[0];
  const active = isLockActive(t);
  return {
    id: t.id,
    status: t.status,
    priority: t.priority,
    dueDate: t.dueDate?.toISOString() ?? null,
    dataset: t.dataset,
    item: t.item,
    assignee: t.assignee,
    lockedBy: active ? t.lockedBy : null,
    lockExpiresAt: active ? (lockExpiry(t.lockedAt)?.toISOString() ?? null) : null,
    submittedAt: t.submittedAt?.toISOString() ?? null,
    lastReview: last
      ? { decision: last.decision, comment: last.comment, reviewer: last.reviewer.name, createdAt: last.createdAt.toISOString() }
      : null,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
};
