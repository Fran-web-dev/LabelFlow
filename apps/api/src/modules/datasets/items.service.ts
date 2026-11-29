import type { DatasetItemDto, ItemStatus } from '@labelflow/shared';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { audit } from '../../lib/audit';
import { notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import type { Ctx } from '../../middleware/auth';
import { storage } from '../../storage';
import { annotationInclude, toAnnotationDto } from '../annotations/annotations.mapper';
import { getDatasetOrThrow } from './datasets.service';
import { FileRejected, parseTextFile, safeFileName, validateImage } from './upload.validation';

const itemInclude = {
  annotations: { where: { deletedAt: null }, include: annotationInclude, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.DatasetItemInclude;

type ItemRow = Prisma.DatasetItemGetPayload<{ include: typeof itemInclude }>;

export const toItemDto = (i: ItemRow, withAnnotations = true): DatasetItemDto => ({
  id: i.id,
  datasetId: i.datasetId,
  fileName: i.fileName,
  mimeType: i.mimeType,
  sizeBytes: i.sizeBytes,
  width: i.width,
  height: i.height,
  text: i.textContent,
  status: i.status,
  annotationCount: i.annotations.length,
  ...(withAnnotations ? { annotations: i.annotations.map(toAnnotationDto) } : {}),
  createdAt: i.createdAt.toISOString(),
});

export const getItemRow = async (orgId: string, itemId: string) => {
  const item = await prisma.datasetItem.findFirst({
    where: { id: itemId, organizationId: orgId, deletedAt: null, dataset: { deletedAt: null } },
    include: itemInclude,
  });
  if (!item) throw notFound('Item');
  return item;
};

export interface ItemFilters {
  page: number;
  pageSize: number;
  status?: ItemStatus;
  q?: string;
  order: 'asc' | 'desc';
}

export const listItems = async (c: Ctx, datasetId: string, f: ItemFilters) => {
  await getDatasetOrThrow(c.orgId, datasetId);
  const where: Prisma.DatasetItemWhereInput = {
    datasetId,
    organizationId: c.orgId,
    deletedAt: null,
    ...(f.status ? { status: f.status } : {}),
    ...(f.q
      ? { OR: [{ fileName: { contains: f.q, mode: 'insensitive' } }, { textContent: { contains: f.q, mode: 'insensitive' } }] }
      : {}),
  };
  const [total, rows, tasks] = await Promise.all([
    prisma.datasetItem.count({ where }),
    prisma.datasetItem.findMany({
      where,
      include: itemInclude,
      orderBy: [{ createdAt: f.order }, { fileName: 'asc' }],
      skip: (f.page - 1) * f.pageSize,
      take: f.pageSize,
    }),
    prisma.annotationTask.findMany({ where: { datasetId, item: where }, select: { itemId: true, id: true } }),
  ]);
  const taskByItem = new Map(tasks.map((t) => [t.itemId, t.id]));
  return {
    data: rows.map((r) => ({ ...toItemDto(r), taskId: taskByItem.get(r.id) ?? null })),
    total,
  };
};

export const getItem = async (c: Ctx, itemId: string) => toItemDto(await getItemRow(c.orgId, itemId));

export const readItemFile = async (c: Ctx, itemId: string) => {
  const item = await prisma.datasetItem.findFirst({
    where: { id: itemId, organizationId: c.orgId, deletedAt: null },
    select: { storageKey: true, mimeType: true, fileName: true, textContent: true },
  });
  if (!item) throw notFound('Item');
  if (item.textContent !== null || !item.storageKey) {
    return { kind: 'text' as const, text: item.textContent ?? '', fileName: item.fileName };
  }
  return { kind: 'file' as const, stream: await storage.get(item.storageKey), mimeType: item.mimeType, fileName: item.fileName };
};

export interface UploadFile {
  originalname: string;
  buffer: Buffer;
  size: number;
}

export interface UploadResult {
  created: number;
  files: { fileName: string; status: 'accepted' | 'rejected'; records?: number; reason?: string }[];
}

export const uploadItems = async (c: Ctx, datasetId: string, files: UploadFile[]): Promise<UploadResult> => {
  const dataset = await getDatasetOrThrow(c.orgId, datasetId);
  const result: UploadResult = { created: 0, files: [] };
  const rows: Prisma.DatasetItemCreateManyInput[] = [];
  const storedKeys: string[] = [];

  for (const file of files) {
    const fileName = safeFileName(file.originalname);
    try {
      const key = `${c.orgId}/${datasetId}/${randomUUID()}${path.extname(fileName).toLowerCase()}`;
      if (dataset.dataType === 'IMAGE') {
        const img = validateImage(fileName, file.buffer);
        await storage.put(key, file.buffer, img.mimeType);
        storedKeys.push(key);
        rows.push({
          organizationId: c.orgId,
          datasetId,
          fileName,
          storageKey: key,
          mimeType: img.mimeType,
          sizeBytes: file.size,
          width: img.width,
          height: img.height,
        });
        result.files.push({ fileName, status: 'accepted', records: 1 });
      } else {
        const parsed = parseTextFile(fileName, file.buffer);
        await storage.put(key, file.buffer, parsed.mimeType);
        storedKeys.push(key);
        for (const r of parsed.records) {
          rows.push({
            organizationId: c.orgId,
            datasetId,
            fileName: r.name,
            storageKey: key,
            mimeType: parsed.mimeType,
            sizeBytes: Buffer.byteLength(r.text, 'utf8'),
            textContent: r.text,
          });
        }
        result.files.push({ fileName, status: 'accepted', records: parsed.records.length });
      }
    } catch (e) {
      if (!(e instanceof FileRejected)) throw e;
      result.files.push({ fileName, status: 'rejected', reason: e.message });
    }
  }

  if (rows.length > 0) {
    try {
      await prisma.$transaction(async (tx) => {
        await tx.datasetItem.createMany({ data: rows });
        await tx.dataset.update({ where: { id: datasetId }, data: { updatedAt: new Date() } });
        await audit(
          {
            organizationId: c.orgId,
            actorId: c.userId,
            action: 'dataset.uploaded',
            entityType: 'dataset',
            entityId: datasetId,
            meta: { items: rows.length, files: result.files.filter((f) => f.status === 'accepted').length },
          },
          tx,
        );
      });
    } catch (e) {
      await Promise.allSettled(storedKeys.map((k) => storage.delete(k)));
      throw e;
    }
  }
  result.created = rows.length;
  return result;
};

export const deleteItem = async (c: Ctx, itemId: string) => {
  const item = await getItemRow(c.orgId, itemId);
  await prisma.$transaction(async (tx) => {
    await tx.datasetItem.update({ where: { id: item.id }, data: { deletedAt: new Date() } });
    await tx.annotationTask.deleteMany({ where: { itemId: item.id, status: { in: ['PENDING', 'IN_PROGRESS'] } } });
    await audit({ organizationId: c.orgId, actorId: c.userId, action: 'item.deleted', entityType: 'item', entityId: item.id, meta: { fileName: item.fileName } }, tx);
  });
};
