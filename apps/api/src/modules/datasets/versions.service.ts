import type { DatasetVersionDto } from '@labelflow/shared';
import type { Prisma } from '@prisma/client';
import { audit } from '../../lib/audit';
import { notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import type { Ctx } from '../../middleware/auth';
import { readData } from '../annotations/annotations.mapper';
import { getDatasetOrThrow } from './datasets.service';

export interface SnapshotAnnotation {
  id: string;
  kind: 'BBOX' | 'CLASSIFICATION' | 'SPAN';
  classId: string;
  className: string;
  bbox?: { x: number; y: number; width: number; height: number };
  span?: { start: number; end: number; text: string };
}
export interface SnapshotItem {
  id: string;
  fileName: string;
  width: number | null;
  height: number | null;
  text: string | null;
  status: string;
  annotations: SnapshotAnnotation[];
}

export const buildSnapshot = async (datasetId: string): Promise<SnapshotItem[]> => {
  const items = await prisma.datasetItem.findMany({
    where: { datasetId, deletedAt: null },
    orderBy: [{ fileName: 'asc' }, { createdAt: 'asc' }],
    include: {
      annotations: { where: { deletedAt: null }, include: { class: { select: { name: true } } }, orderBy: { createdAt: 'asc' } },
    },
  });
  return items.map((i) => ({
    id: i.id,
    fileName: i.fileName,
    width: i.width,
    height: i.height,
    text: i.textContent,
    status: i.status,
    annotations: i.annotations.map((a) => ({ id: a.id, kind: a.kind, classId: a.classId, className: a.class.name, ...readData(a.data) })),
  }));
};

const toDto = (v: Prisma.DatasetVersionGetPayload<{ include: { createdBy: { select: { name: true } } } }>): DatasetVersionDto => ({
  id: v.id,
  version: v.version,
  note: v.note,
  itemCount: v.itemCount,
  annotationCount: v.annotationCount,
  createdBy: v.createdBy.name,
  createdAt: v.createdAt.toISOString(),
});

export const listVersions = async (c: Ctx, datasetId: string) => {
  await getDatasetOrThrow(c.orgId, datasetId);
  const rows = await prisma.datasetVersion.findMany({
    where: { datasetId },
    include: { createdBy: { select: { name: true } } },
    orderBy: { version: 'desc' },
  });
  return rows.map(toDto);
};

export const createVersion = async (c: Ctx, datasetId: string, note: string) => {
  await getDatasetOrThrow(c.orgId, datasetId);
  const snapshot = await buildSnapshot(datasetId);
  const version = await prisma.$transaction(async (tx) => {
    const d = await tx.dataset.update({ where: { id: datasetId }, data: { currentVersion: { increment: 1 } } });
    const v = await tx.datasetVersion.create({
      data: {
        datasetId,
        version: d.currentVersion,
        note,
        snapshot: snapshot as unknown as Prisma.InputJsonValue,
        itemCount: snapshot.length,
        annotationCount: snapshot.reduce((s, i) => s + i.annotations.length, 0),
        createdById: c.userId,
      },
      include: { createdBy: { select: { name: true } } },
    });
    await audit({ organizationId: c.orgId, actorId: c.userId, action: 'dataset.versioned', entityType: 'dataset', entityId: datasetId, meta: { version: v.version } }, tx);
    return v;
  });
  return toDto(version);
};

export const getVersionSnapshot = async (datasetId: string, version: number): Promise<SnapshotItem[]> => {
  const v = await prisma.datasetVersion.findUnique({ where: { datasetId_version: { datasetId, version } } });
  if (!v) throw notFound('Dataset version');
  return v.snapshot as unknown as SnapshotItem[];
};
