import type { AnnotationInput, BBox, Span } from '@labelflow/shared';
import { annotationKindForTaskType } from '@labelflow/shared';
import type { Prisma } from '@prisma/client';
import { audit } from '../../lib/audit';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import type { Ctx } from '../../middleware/auth';
import { lockTask } from '../tasks/tasks.service';
import { annotationInclude, readData, toAnnotationDto } from './annotations.mapper';

/** Single-annotation edits go through the item's task lock, exactly like the bulk save. */
const lockedTaskForItem = async (c: Ctx, itemId: string) => {
  const task = await prisma.annotationTask.findFirst({ where: { itemId, organizationId: c.orgId } });
  if (!task) throw conflict('Create a task for this item before annotating it');
  await lockTask(c, task.id);
  return task;
};

export const listAnnotations = async (c: Ctx, f: { itemId?: string; datasetId?: string; page: number; pageSize: number }) => {
  const where: Prisma.AnnotationWhereInput = {
    organizationId: c.orgId,
    deletedAt: null,
    item: { deletedAt: null, ...(f.datasetId ? { datasetId: f.datasetId } : {}) },
    ...(f.itemId ? { itemId: f.itemId } : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.annotation.count({ where }),
    prisma.annotation.findMany({ where, include: annotationInclude, orderBy: { createdAt: 'desc' }, skip: (f.page - 1) * f.pageSize, take: f.pageSize }),
  ]);
  return { data: rows.map(toAnnotationDto), total };
};

const checkShape = async (datasetId: string, classId: string, kind: AnnotationInput['kind'], text: string | null, span?: Span) => {
  const dataset = await prisma.dataset.findUniqueOrThrow({ where: { id: datasetId } });
  if (annotationKindForTaskType(dataset.taskType) !== kind) throw badRequest(`This dataset does not accept ${kind} annotations`);
  const cls = await prisma.annotationClass.findFirst({ where: { id: classId, datasetId, deletedAt: null } });
  if (!cls) throw badRequest('Class does not belong to this dataset');
  if (span && (text === null || text.slice(span.start, span.end) !== span.text)) throw badRequest('Span does not match the document');
};

export const createAnnotation = async (c: Ctx, input: { itemId: string } & AnnotationInput) => {
  const item = await prisma.datasetItem.findFirst({ where: { id: input.itemId, organizationId: c.orgId, deletedAt: null } });
  if (!item) throw notFound('Item');
  const task = await lockedTaskForItem(c, item.id);
  await checkShape(item.datasetId, input.classId, input.kind, item.textContent, input.kind === 'SPAN' ? input.span : undefined);
  const a = await prisma.annotation.create({
    data: {
      organizationId: c.orgId,
      itemId: item.id,
      taskId: task.id,
      classId: input.classId,
      kind: input.kind,
      data: input.kind === 'BBOX' ? { bbox: input.bbox } : input.kind === 'SPAN' ? { span: input.span } : {},
      createdById: c.userId,
      updatedById: c.userId,
    },
    include: annotationInclude,
  });
  await audit({ organizationId: c.orgId, actorId: c.userId, action: 'annotation.created', entityType: 'annotation', entityId: a.id });
  return toAnnotationDto(a);
};

const getOwned = async (c: Ctx, id: string) => {
  const a = await prisma.annotation.findFirst({ where: { id, organizationId: c.orgId, deletedAt: null }, include: { item: true } });
  if (!a) throw notFound('Annotation');
  return a;
};

export const updateAnnotation = async (c: Ctx, id: string, input: { classId?: string; bbox?: BBox; span?: Span }) => {
  const a = await getOwned(c, id);
  await lockedTaskForItem(c, a.itemId);
  const classId = input.classId ?? a.classId;
  await checkShape(a.item.datasetId, classId, a.kind, a.item.textContent, input.span);
  const data = { ...readData(a.data), ...(a.kind === 'BBOX' && input.bbox ? { bbox: input.bbox } : {}), ...(a.kind === 'SPAN' && input.span ? { span: input.span } : {}) };
  const updated = await prisma.annotation.update({
    where: { id },
    data: { classId, data, updatedById: c.userId },
    include: annotationInclude,
  });
  await audit({ organizationId: c.orgId, actorId: c.userId, action: 'annotation.updated', entityType: 'annotation', entityId: id });
  return toAnnotationDto(updated);
};

export const deleteAnnotation = async (c: Ctx, id: string) => {
  const a = await getOwned(c, id);
  await lockedTaskForItem(c, a.itemId);
  await prisma.annotation.update({ where: { id }, data: { deletedAt: new Date(), updatedById: c.userId } });
  await audit({ organizationId: c.orgId, actorId: c.userId, action: 'annotation.deleted', entityType: 'annotation', entityId: id });
};
