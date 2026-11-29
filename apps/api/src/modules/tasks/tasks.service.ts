import { annotationKindForTaskType, can, type AnnotationInput, type Priority, type TaskDetailDto, type TaskStatus } from '@labelflow/shared';
import type { Prisma } from '@prisma/client';
import { env } from '../../config/env';
import { audit } from '../../lib/audit';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors';
import { prisma, type Tx } from '../../lib/prisma';
import type { Ctx } from '../../middleware/auth';
import { getDatasetOrThrow } from '../datasets/datasets.service';
import { getItemRow, toItemDto } from '../datasets/items.service';
import { listTaskReviews } from '../reviews/reviews.service';
import { isLockActive, taskInclude, toTaskDto } from './tasks.mapper';

const EDITABLE: TaskStatus[] = ['PENDING', 'IN_PROGRESS', 'REJECTED'];

export const getTaskRow = async (orgId: string, id: string) => {
  const t = await prisma.annotationTask.findFirst({
    where: { id, organizationId: orgId, dataset: { deletedAt: null }, item: { deletedAt: null } },
    include: taskInclude,
  });
  if (!t) throw notFound('Task');
  return t;
};

const visibility = (c: Ctx): Prisma.AnnotationTaskWhereInput =>
  can(c.role, 'task:viewAll') ? {} : { OR: [{ assigneeId: c.userId }, { assigneeId: null, status: 'PENDING' }] };

const assertVisible = (c: Ctx, t: { assigneeId: string | null; status: TaskStatus }) => {
  if (can(c.role, 'task:viewAll')) return;
  if (t.assigneeId === c.userId || (t.assigneeId === null && t.status === 'PENDING')) return;
  throw notFound('Task');
};

const assertAnnotatorMember = async (orgId: string, userId: string) => {
  const m = await prisma.organizationMember.findFirst({ where: { organizationId: orgId, userId } });
  if (!m) throw badRequest('Assignee is not a member of this organization');
  if (!can(m.role, 'task:annotate')) throw badRequest('Assignee must be an annotator, project manager or admin');
};

export interface TaskFilters {
  page: number;
  pageSize: number;
  status?: TaskStatus;
  datasetId?: string;
  mine?: boolean;
  priority?: Priority;
  q?: string;
  sort?: string;
  order: 'asc' | 'desc';
}

export const listTasks = async (c: Ctx, f: TaskFilters) => {
  const where: Prisma.AnnotationTaskWhereInput = {
    organizationId: c.orgId,
    dataset: { deletedAt: null },
    item: { deletedAt: null, ...(f.q ? { fileName: { contains: f.q, mode: 'insensitive' } } : {}) },
    ...(f.status ? { status: f.status } : {}),
    ...(f.datasetId ? { datasetId: f.datasetId } : {}),
    ...(f.priority ? { priority: f.priority } : {}),
    ...(f.mine ? { assigneeId: c.userId } : {}),
    AND: [visibility(c)],
  };
  const sortable = ['createdAt', 'updatedAt', 'dueDate', 'priority', 'status'];
  const sort = f.sort && sortable.includes(f.sort) ? f.sort : 'createdAt';
  const [total, rows] = await Promise.all([
    prisma.annotationTask.count({ where }),
    prisma.annotationTask.findMany({
      where,
      include: taskInclude,
      orderBy: [{ [sort]: f.order }, { id: 'asc' }],
      skip: (f.page - 1) * f.pageSize,
      take: f.pageSize,
    }),
  ]);
  return { data: rows.map(toTaskDto), total };
};

export const createTasks = async (
  c: Ctx,
  input: { datasetId: string; itemIds?: string[]; priority: Priority; dueDate?: string; assigneeId?: string },
) => {
  await getDatasetOrThrow(c.orgId, input.datasetId);
  if (input.assigneeId) await assertAnnotatorMember(c.orgId, input.assigneeId);
  const items = await prisma.datasetItem.findMany({
    where: {
      datasetId: input.datasetId,
      organizationId: c.orgId,
      deletedAt: null,
      task: null,
      ...(input.itemIds ? { id: { in: input.itemIds } } : {}),
    },
    select: { id: true },
  });
  if (items.length === 0) return { created: 0 };
  await prisma.$transaction(async (tx) => {
    for (const item of items) {
      const task = await tx.annotationTask.create({
        data: {
          organizationId: c.orgId,
          datasetId: input.datasetId,
          itemId: item.id,
          priority: input.priority,
          dueDate: input.dueDate ? new Date(input.dueDate) : null,
          assigneeId: input.assigneeId ?? null,
          createdById: c.userId,
        },
      });
      if (input.assigneeId) {
        await tx.taskAssignment.create({ data: { taskId: task.id, userId: input.assigneeId, assignedById: c.userId } });
      }
    }
    await audit(
      { organizationId: c.orgId, actorId: c.userId, action: 'tasks.created', entityType: 'dataset', entityId: input.datasetId, meta: { count: items.length, assigneeId: input.assigneeId ?? null } },
      tx,
    );
  });
  return { created: items.length };
};

const reassignTx = async (tx: Tx, c: Ctx, taskId: string, assigneeId: string | null) => {
  await tx.taskAssignment.updateMany({ where: { taskId, active: true }, data: { active: false, endedAt: new Date() } });
  if (assigneeId) await tx.taskAssignment.create({ data: { taskId, userId: assigneeId, assignedById: c.userId } });
};

export const assignTask = async (c: Ctx, id: string, assigneeId: string | null) => {
  const t = await getTaskRow(c.orgId, id);
  if (!EDITABLE.includes(t.status)) throw conflict(`A ${t.status.toLowerCase()} task cannot be reassigned`);
  if (assigneeId) await assertAnnotatorMember(c.orgId, assigneeId);
  await prisma.$transaction(async (tx) => {
    await tx.annotationTask.update({ where: { id }, data: { assigneeId, lockedById: null, lockedAt: null } });
    await reassignTx(tx, c, id, assigneeId);
    await audit({ organizationId: c.orgId, actorId: c.userId, action: 'task.assigned', entityType: 'task', entityId: id, meta: { from: t.assigneeId, to: assigneeId } }, tx);
  });
  return toTaskDto(await getTaskRow(c.orgId, id));
};

export const updateTask = async (c: Ctx, id: string, input: { priority?: Priority; dueDate?: string | null }) => {
  await getTaskRow(c.orgId, id);
  await prisma.annotationTask.update({
    where: { id },
    data: {
      ...(input.priority ? { priority: input.priority } : {}),
      ...(input.dueDate !== undefined ? { dueDate: input.dueDate ? new Date(input.dueDate) : null } : {}),
    },
  });
  await audit({ organizationId: c.orgId, actorId: c.userId, action: 'task.updated', entityType: 'task', entityId: id, meta: input });
  return toTaskDto(await getTaskRow(c.orgId, id));
};

export const claimTask = async (c: Ctx, id: string) => {
  if (!can(c.role, 'task:annotate')) throw forbidden();
  const res = await prisma.$transaction(async (tx) => {
    const r = await tx.annotationTask.updateMany({
      where: { id, organizationId: c.orgId, assigneeId: null, status: 'PENDING' },
      data: { assigneeId: c.userId },
    });
    if (r.count === 1) {
      await reassignTx(tx, { ...c }, id, c.userId);
      await audit({ organizationId: c.orgId, actorId: c.userId, action: 'task.claimed', entityType: 'task', entityId: id }, tx);
    }
    return r.count;
  });
  if (res === 0) throw conflict('This task is no longer available');
  return toTaskDto(await getTaskRow(c.orgId, id));
};

const assertCanWork = (c: Ctx, t: { assigneeId: string | null; status: TaskStatus }) => {
  if (!can(c.role, 'task:annotate')) throw forbidden();
  if (!EDITABLE.includes(t.status)) throw conflict(`This task is ${t.status.toLowerCase()} and cannot be edited`);
  if (t.assigneeId === c.userId || can(c.role, 'task:assign')) return;
  throw forbidden(t.assigneeId ? 'This task is assigned to someone else' : 'Claim this task before working on it');
};

/** Acquires or renews the edit lock. Uses a conditional update so two editors can never hold it at once. */
export const lockTask = async (c: Ctx, id: string) => {
  const t = await getTaskRow(c.orgId, id);
  assertCanWork(c, t);
  const staleBefore = new Date(Date.now() - env.TASK_LOCK_MINUTES * 60_000);
  const now = new Date();
  const res = await prisma.$transaction(async (tx) => {
    const r = await tx.annotationTask.updateMany({
      where: {
        id,
        organizationId: c.orgId,
        status: { in: EDITABLE },
        OR: [{ lockedById: null }, { lockedById: c.userId }, { lockedAt: { lt: staleBefore } }],
      },
      data: { lockedById: c.userId, lockedAt: now, ...(t.status === 'PENDING' ? { status: 'IN_PROGRESS' } : {}) },
    });
    if (r.count === 1 && t.status === 'PENDING') {
      await tx.datasetItem.update({ where: { id: t.itemId }, data: { status: 'IN_PROGRESS' } });
    }
    return r.count;
  });
  if (res === 0) {
    const fresh = await getTaskRow(c.orgId, id);
    throw conflict(`This task is being edited by ${fresh.lockedBy?.name ?? 'another user'}`, { lockedBy: fresh.lockedBy });
  }
  return toTaskDto(await getTaskRow(c.orgId, id));
};

export const unlockTask = async (c: Ctx, id: string) => {
  await prisma.annotationTask.updateMany({
    where: { id, organizationId: c.orgId, lockedById: c.userId },
    data: { lockedById: null, lockedAt: null },
  });
};

const assertHoldsLock = (c: Ctx, t: { lockedById: string | null; lockedAt: Date | null }) => {
  if (t.lockedById !== c.userId || !isLockActive(t)) {
    throw conflict('You no longer hold the edit lock for this task. Reopen it to continue.');
  }
};

const validateAnnotations = (
  taskType: Parameters<typeof annotationKindForTaskType>[0],
  classIds: Set<string>,
  annotations: AnnotationInput[],
  text: string | null,
) => {
  const expected = annotationKindForTaskType(taskType);
  for (const a of annotations) {
    if (a.kind !== expected) throw badRequest(`This dataset expects ${expected} annotations, got ${a.kind}`);
    if (!classIds.has(a.classId)) throw badRequest('Annotation uses a class that does not belong to this dataset');
    if (a.kind === 'SPAN') {
      if (text === null) throw badRequest('Span annotations require a text item');
      if (a.span.end > text.length || text.slice(a.span.start, a.span.end) !== a.span.text) {
        throw badRequest(`Span "${a.span.text}" does not match the document at ${a.span.start}-${a.span.end}`);
      }
    }
  }
  if (expected === 'CLASSIFICATION') {
    const unique = new Set(annotations.map((a) => a.classId));
    if (unique.size !== annotations.length) throw badRequest('Duplicate labels are not allowed');
    if (taskType !== 'IMAGE_CLASSIFICATION' && annotations.length > 1) throw badRequest('Select a single label for this task');
  }
};

/** Replaces all annotations of the task's item in one transaction. */
export const saveAnnotations = async (c: Ctx, id: string, annotations: AnnotationInput[]) => {
  const t = await getTaskRow(c.orgId, id);
  assertCanWork(c, t);
  assertHoldsLock(c, t);
  const [item, classes] = await Promise.all([
    getItemRow(c.orgId, t.itemId),
    prisma.annotationClass.findMany({ where: { datasetId: t.datasetId, deletedAt: null }, select: { id: true } }),
  ]);
  validateAnnotations(t.dataset.taskType, new Set(classes.map((k) => k.id)), annotations, item.textContent);

  await prisma.$transaction(async (tx) => {
    await tx.annotation.updateMany({ where: { itemId: t.itemId, deletedAt: null }, data: { deletedAt: new Date(), updatedById: c.userId } });
    if (annotations.length > 0) {
      await tx.annotation.createMany({
        data: annotations.map((a) => ({
          organizationId: c.orgId,
          itemId: t.itemId,
          taskId: t.id,
          classId: a.classId,
          kind: a.kind,
          data: a.kind === 'BBOX' ? { bbox: a.bbox } : a.kind === 'SPAN' ? { span: a.span } : {},
          createdById: c.userId,
          updatedById: c.userId,
        })),
      });
    }
    await tx.annotationTask.update({ where: { id }, data: { lockedAt: new Date(), status: 'IN_PROGRESS' } });
    await tx.datasetItem.update({ where: { id: t.itemId }, data: { status: 'IN_PROGRESS' } });
    await audit({ organizationId: c.orgId, actorId: c.userId, action: 'annotations.saved', entityType: 'task', entityId: id, meta: { count: annotations.length } }, tx);
  });
  return toItemDto(await getItemRow(c.orgId, t.itemId));
};

export const submitTask = async (c: Ctx, id: string) => {
  const t = await getTaskRow(c.orgId, id);
  assertCanWork(c, t);
  assertHoldsLock(c, t);
  const count = await prisma.annotation.count({ where: { itemId: t.itemId, deletedAt: null } });
  if (count === 0) throw badRequest('Add at least one annotation before submitting');
  await prisma.$transaction(async (tx) => {
    const r = await tx.annotationTask.updateMany({
      where: { id, lockedById: c.userId, status: { in: EDITABLE } },
      data: { status: 'SUBMITTED', submittedAt: new Date(), lockedById: null, lockedAt: null, assigneeId: t.assigneeId ?? c.userId },
    });
    if (r.count === 0) throw conflict('Task changed while submitting; reload and try again');
    await tx.datasetItem.update({ where: { id: t.itemId }, data: { status: 'SUBMITTED' } });
    await audit({ organizationId: c.orgId, actorId: c.userId, action: 'task.submitted', entityType: 'task', entityId: id, meta: { annotations: count } }, tx);
  });
  return toTaskDto(await getTaskRow(c.orgId, id));
};

export const getTaskDetail = async (c: Ctx, id: string): Promise<TaskDetailDto> => {
  const t = await getTaskRow(c.orgId, id);
  assertVisible(c, t);
  const [item, classes, history, siblings] = await Promise.all([
    getItemRow(c.orgId, t.itemId),
    prisma.annotationClass.findMany({ where: { datasetId: t.datasetId, deletedAt: null }, orderBy: { createdAt: 'asc' } }),
    listTaskReviews(t.id),
    prisma.annotationTask.findMany({
      where: { datasetId: t.datasetId, organizationId: c.orgId, item: { deletedAt: null }, AND: [visibility(c)] },
      select: { id: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    }),
  ]);
  const idx = siblings.findIndex((s) => s.id === id);
  let canEdit = false;
  try {
    assertCanWork(c, t);
    canEdit = true;
  } catch {
    canEdit = false;
  }
  return {
    ...toTaskDto(t),
    itemDetail: toItemDto(item),
    classes: classes.map((k) => ({ id: k.id, name: k.name, color: k.color })),
    history,
    canEdit,
    neighbors: { prevId: idx > 0 ? (siblings[idx - 1]?.id ?? null) : null, nextId: idx >= 0 ? (siblings[idx + 1]?.id ?? null) : null },
  };
};
