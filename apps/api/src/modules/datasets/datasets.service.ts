import type { AnnotationClassDto, CreateDatasetInput, DatasetDto, ItemStatus } from '@labelflow/shared';
import { TASK_TYPES_BY_DATA_TYPE } from '@labelflow/shared';
import type { Prisma } from '@prisma/client';
import { audit } from '../../lib/audit';
import { badRequest, notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import type { Ctx } from '../../middleware/auth';

const include = {
  project: { select: { name: true } },
  owner: { select: { id: true, name: true } },
  classes: { where: { deletedAt: null }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.DatasetInclude;

type DatasetRow = Prisma.DatasetGetPayload<{ include: typeof include }>;

export const getDatasetOrThrow = async (orgId: string, id: string) => {
  const d = await prisma.dataset.findFirst({ where: { id, organizationId: orgId, deletedAt: null } });
  if (!d) throw notFound('Dataset');
  return d;
};

const toDtos = async (rows: DatasetRow[]): Promise<DatasetDto[]> => {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [counts, classCounts] = await Promise.all([
    prisma.datasetItem.groupBy({
      by: ['datasetId', 'status'],
      where: { datasetId: { in: ids }, deletedAt: null },
      _count: { _all: true },
    }),
    prisma.annotation.groupBy({
      by: ['classId'],
      where: { deletedAt: null, item: { datasetId: { in: ids }, deletedAt: null } },
      _count: { _all: true },
    }),
  ]);
  const classCount = new Map(classCounts.map((c) => [c.classId, c._count._all]));
  return rows.map((d) => {
    const mine = counts.filter((c) => c.datasetId === d.id);
    const n = (statuses: ItemStatus[]) =>
      mine.filter((c) => statuses.includes(c.status)).reduce((s, c) => s + c._count._all, 0);
    const itemCount = n(['UNLABELED', 'IN_PROGRESS', 'SUBMITTED', 'APPROVED', 'REJECTED']);
    const annotatedCount = n(['SUBMITTED', 'APPROVED']);
    const approvedCount = n(['APPROVED']);
    const touched = itemCount - n(['UNLABELED']);
    return {
      id: d.id,
      name: d.name,
      description: d.description,
      dataType: d.dataType,
      taskType: d.taskType,
      projectId: d.projectId,
      projectName: d.project.name,
      owner: d.owner,
      itemCount,
      annotatedCount,
      approvedCount,
      annotationStatus:
        itemCount > 0 && approvedCount === itemCount ? 'COMPLETED' : touched > 0 ? 'IN_PROGRESS' : 'NOT_STARTED',
      version: d.currentVersion,
      classes: d.classes.map(
        (c): AnnotationClassDto => ({ id: c.id, name: c.name, color: c.color, annotationCount: classCount.get(c.id) ?? 0 }),
      ),
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
    };
  });
};

export interface DatasetFilters {
  q?: string;
  projectId?: string;
  dataType?: 'IMAGE' | 'TEXT';
  page: number;
  pageSize: number;
  sort?: string;
  order: 'asc' | 'desc';
}

export const listDatasets = async (c: Ctx, f: DatasetFilters) => {
  const where: Prisma.DatasetWhereInput = {
    organizationId: c.orgId,
    deletedAt: null,
    project: { deletedAt: null },
    ...(f.q ? { name: { contains: f.q, mode: 'insensitive' } } : {}),
    ...(f.projectId ? { projectId: f.projectId } : {}),
    ...(f.dataType ? { dataType: f.dataType } : {}),
  };
  const sortField = f.sort === 'name' || f.sort === 'createdAt' ? f.sort : 'updatedAt';
  const [total, rows] = await Promise.all([
    prisma.dataset.count({ where }),
    prisma.dataset.findMany({
      where,
      include,
      orderBy: { [sortField]: f.order },
      skip: (f.page - 1) * f.pageSize,
      take: f.pageSize,
    }),
  ]);
  return { data: await toDtos(rows), total };
};

export const getDataset = async (c: Ctx, id: string): Promise<DatasetDto> => {
  const row = await prisma.dataset.findFirst({ where: { id, organizationId: c.orgId, deletedAt: null }, include });
  if (!row) throw notFound('Dataset');
  const [dto] = await toDtos([row]);
  return dto as DatasetDto;
};

export const createDataset = async (c: Ctx, input: CreateDatasetInput) => {
  if (!TASK_TYPES_BY_DATA_TYPE[input.dataType].includes(input.taskType)) {
    throw badRequest(`Task type ${input.taskType} is not valid for ${input.dataType} datasets`);
  }
  const project = await prisma.project.findFirst({ where: { id: input.projectId, organizationId: c.orgId, deletedAt: null } });
  if (!project) throw notFound('Project');
  const names = new Set(input.classes.map((k) => k.name.toLowerCase()));
  if (names.size !== input.classes.length) throw badRequest('Class names must be unique');

  const dataset = await prisma.$transaction(async (tx) => {
    const d = await tx.dataset.create({
      data: {
        organizationId: c.orgId,
        projectId: project.id,
        ownerId: c.userId,
        name: input.name,
        description: input.description,
        dataType: input.dataType,
        taskType: input.taskType,
        classes: { create: input.classes },
      },
    });
    await audit({ organizationId: c.orgId, actorId: c.userId, action: 'dataset.created', entityType: 'dataset', entityId: d.id, meta: { name: d.name } }, tx);
    return d;
  });
  return getDataset(c, dataset.id);
};

export const updateDataset = async (c: Ctx, id: string, input: { name?: string; description?: string; projectId?: string }) => {
  await getDatasetOrThrow(c.orgId, id);
  if (input.projectId) {
    const p = await prisma.project.findFirst({ where: { id: input.projectId, organizationId: c.orgId, deletedAt: null } });
    if (!p) throw notFound('Project');
  }
  await prisma.dataset.update({ where: { id }, data: input });
  await audit({ organizationId: c.orgId, actorId: c.userId, action: 'dataset.updated', entityType: 'dataset', entityId: id, meta: input });
  return getDataset(c, id);
};

export const deleteDataset = async (c: Ctx, id: string) => {
  await getDatasetOrThrow(c.orgId, id);
  await prisma.$transaction(async (tx) => {
    await tx.dataset.update({ where: { id }, data: { deletedAt: new Date() } });
    await audit({ organizationId: c.orgId, actorId: c.userId, action: 'dataset.deleted', entityType: 'dataset', entityId: id }, tx);
  });
};

export const createClass = async (c: Ctx, datasetId: string, input: { name: string; color: string }) => {
  await getDatasetOrThrow(c.orgId, datasetId);
  const existing = await prisma.annotationClass.findFirst({ where: { datasetId, name: input.name } });
  const cls = existing
    ? await prisma.annotationClass.update({ where: { id: existing.id }, data: { color: input.color, deletedAt: null } })
    : await prisma.annotationClass.create({ data: { datasetId, ...input } });
  await audit({ organizationId: c.orgId, actorId: c.userId, action: 'class.created', entityType: 'dataset', entityId: datasetId, meta: input });
  return { id: cls.id, name: cls.name, color: cls.color };
};

export const createClasses = async (c: Ctx, datasetId: string, input: { classes: { name: string; color: string }[] }) => {
  await getDatasetOrThrow(c.orgId, datasetId);
  const names = new Set(input.classes.map((item) => item.name.toLocaleLowerCase()));
  if (names.size !== input.classes.length) throw badRequest('Class names must be unique');

  const result = await prisma.$transaction(async (tx) => {
    let added = 0;
    let restored = 0;
    let alreadyPresent = 0;
    for (const item of input.classes) {
      const current = await tx.annotationClass.findUnique({ where: { datasetId_name: { datasetId, name: item.name } } });
      if (!current) {
        await tx.annotationClass.create({ data: { datasetId, ...item } });
        added++;
      } else if (current.deletedAt) {
        await tx.annotationClass.update({ where: { id: current.id }, data: { color: item.color, deletedAt: null } });
        restored++;
      } else {
        alreadyPresent++;
      }
    }
    await audit({
      organizationId: c.orgId,
      actorId: c.userId,
      action: 'classes.imported',
      entityType: 'dataset',
      entityId: datasetId,
      meta: { added, restored, alreadyPresent },
    }, tx);
    return { added, restored, alreadyPresent };
  });
  return result;
};

const getClassOrThrow = async (c: Ctx, classId: string) => {
  const cls = await prisma.annotationClass.findFirst({
    where: { id: classId, deletedAt: null, dataset: { organizationId: c.orgId, deletedAt: null } },
  });
  if (!cls) throw notFound('Class');
  return cls;
};

export const updateClass = async (c: Ctx, classId: string, input: { name?: string; color?: string }) => {
  const cls = await getClassOrThrow(c, classId);
  const updated = await prisma.annotationClass.update({ where: { id: cls.id }, data: input });
  await audit({ organizationId: c.orgId, actorId: c.userId, action: 'class.updated', entityType: 'dataset', entityId: cls.datasetId, meta: input });
  return { id: updated.id, name: updated.name, color: updated.color };
};

export const deleteClass = async (c: Ctx, classId: string) => {
  const cls = await getClassOrThrow(c, classId);
  const used = await prisma.annotation.count({ where: { classId, deletedAt: null } });
  if (used > 0) throw badRequest(`This class is used by ${used} annotation(s); remove them first`);
  await prisma.annotationClass.update({ where: { id: cls.id }, data: { deletedAt: new Date() } });
  await audit({ organizationId: c.orgId, actorId: c.userId, action: 'class.deleted', entityType: 'dataset', entityId: cls.datasetId, meta: { name: cls.name } });
};
