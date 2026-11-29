import type { ExportDto, ExportInput } from '@labelflow/shared';
import { toBboxArray } from '@labelflow/shared';
import type { Prisma } from '@prisma/client';
import Papa from 'papaparse';
import { audit } from '../../lib/audit';
import { badRequest, notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import type { Ctx } from '../../middleware/auth';
import { storage } from '../../storage';
import { getDatasetOrThrow } from '../datasets/datasets.service';
import { buildSnapshot, getVersionSnapshot, type SnapshotItem } from '../datasets/versions.service';

type ImageRecord = {
  image: string;
  width: number | null;
  height: number | null;
  status: string;
  annotations: ({ class: string; bbox: [number, number, number, number] } | { class: string })[];
};
type TextRecord = {
  text: string;
  status: string;
  annotations: ({ label: string; start: number; end: number; text: string } | { label: string })[];
};

const toImageRecord = (i: SnapshotItem): ImageRecord => ({
  image: i.fileName,
  width: i.width,
  height: i.height,
  status: i.status,
  annotations: i.annotations.map((a) => (a.bbox ? { class: a.className, bbox: toBboxArray(a.bbox) } : { class: a.className })),
});

const toTextRecord = (i: SnapshotItem): TextRecord => ({
  text: i.text ?? '',
  status: i.status,
  annotations: i.annotations.map((a) =>
    a.span ? { label: a.className, start: a.span.start, end: a.span.end, text: a.span.text } : { label: a.className },
  ),
});

const csvRows = (dataType: 'IMAGE' | 'TEXT', items: SnapshotItem[]) =>
  items.flatMap((i) => {
    const base = dataType === 'IMAGE' ? { image: i.fileName, width: i.width, height: i.height } : { item: i.fileName, text: i.text ?? '' };
    if (i.annotations.length === 0) return [{ ...base, status: i.status, class: '', x: '', y: '', w: '', h: '', start: '', end: '', span_text: '' }];
    return i.annotations.map((a) => ({
      ...base,
      status: i.status,
      class: a.className,
      x: a.bbox?.x ?? '',
      y: a.bbox?.y ?? '',
      w: a.bbox?.width ?? '',
      h: a.bbox?.height ?? '',
      start: a.span?.start ?? '',
      end: a.span?.end ?? '',
      span_text: a.span?.text ?? '',
    }));
  });

const EXT = { JSON: 'json', JSONL: 'jsonl', CSV: 'csv' } as const;
const MIME = { JSON: 'application/json', JSONL: 'application/x-ndjson', CSV: 'text/csv' } as const;

const toDto = (e: Prisma.ExportGetPayload<{ include: { createdBy: { select: { name: true } } } }>): ExportDto => ({
  id: e.id,
  datasetId: e.datasetId,
  format: e.format,
  status: e.status,
  itemCount: e.itemCount,
  annotationCount: e.annotationCount,
  sizeBytes: e.sizeBytes,
  options: e.options as ExportDto['options'],
  createdBy: e.createdBy.name,
  createdAt: e.createdAt.toISOString(),
});

export const serialize = (
  dataset: { id: string; name: string; dataType: 'IMAGE' | 'TEXT'; taskType: string },
  classes: { id: string; name: string; color: string }[],
  items: SnapshotItem[],
  format: ExportInput['format'],
  version: number | null,
): string => {
  const records = items.map((i) => (dataset.dataType === 'IMAGE' ? toImageRecord(i) : toTextRecord(i)));
  if (format === 'JSONL') return records.map((r) => JSON.stringify(r)).join('\n') + (records.length ? '\n' : '');
  if (format === 'CSV') return Papa.unparse(csvRows(dataset.dataType, items));
  return JSON.stringify(
    {
      dataset: { id: dataset.id, name: dataset.name, dataType: dataset.dataType, taskType: dataset.taskType, version },
      classes: classes.map((k) => ({ name: k.name, color: k.color })),
      exportedAt: new Date().toISOString(),
      bboxFormat: dataset.dataType === 'IMAGE' ? 'normalized [x, y, width, height]' : undefined,
      items: records,
    },
    null,
    2,
  );
};

export const createExport = async (c: Ctx, datasetId: string, input: ExportInput) => {
  const dataset = await getDatasetOrThrow(c.orgId, datasetId);
  const classes = await prisma.annotationClass.findMany({ where: { datasetId, deletedAt: null }, orderBy: { createdAt: 'asc' } });
  if (input.classIds?.some((id) => !classes.some((k) => k.id === id))) throw badRequest('Unknown class in classIds');
  let items = input.version ? await getVersionSnapshot(datasetId, input.version) : await buildSnapshot(datasetId);
  if (input.approvedOnly) items = items.filter((i) => i.status === 'APPROVED');
  if (input.classIds?.length) {
    const keep = new Set(input.classIds);
    items = items.map((i) => ({ ...i, annotations: i.annotations.filter((a) => keep.has(a.classId)) })).filter((i) => i.annotations.length > 0);
  }
  const body = serialize(dataset, classes, items, input.format, input.version ?? null);
  const buf = Buffer.from(body, 'utf8');
  const record = await prisma.export.create({
    data: {
      organizationId: c.orgId,
      datasetId,
      format: input.format,
      options: { approvedOnly: input.approvedOnly, classIds: input.classIds, version: input.version },
      status: 'COMPLETED',
      itemCount: items.length,
      annotationCount: items.reduce((s, i) => s + i.annotations.length, 0),
      sizeBytes: buf.length,
      createdById: c.userId,
    },
  });
  const key = `exports/${c.orgId}/${record.id}.${EXT[input.format]}`;
  try {
    await storage.put(key, buf, MIME[input.format]);
  } catch (e) {
    await prisma.export.update({ where: { id: record.id }, data: { status: 'FAILED' } });
    throw e;
  }
  const saved = await prisma.export.update({
    where: { id: record.id },
    data: { storageKey: key },
    include: { createdBy: { select: { name: true } } },
  });
  await audit({ organizationId: c.orgId, actorId: c.userId, action: 'dataset.exported', entityType: 'dataset', entityId: datasetId, meta: { format: input.format, items: items.length } });
  return toDto(saved);
};

export const listExports = async (c: Ctx, datasetId: string) => {
  await getDatasetOrThrow(c.orgId, datasetId);
  const rows = await prisma.export.findMany({
    where: { datasetId, organizationId: c.orgId },
    include: { createdBy: { select: { name: true } } },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return rows.map(toDto);
};

const getExportRow = async (c: Ctx, id: string) => {
  const e = await prisma.export.findFirst({
    where: { id, organizationId: c.orgId, dataset: { deletedAt: null } },
    include: { createdBy: { select: { name: true } }, dataset: { select: { name: true } } },
  });
  if (!e) throw notFound('Export');
  return e;
};

export const getExport = async (c: Ctx, id: string) => toDto(await getExportRow(c, id));

export const downloadExport = async (c: Ctx, id: string) => {
  const e = await getExportRow(c, id);
  if (e.status !== 'COMPLETED' || !e.storageKey) throw notFound('Export file');
  const safe = e.dataset.name.replace(/[^\w-]+/g, '_').slice(0, 60);
  return { stream: await storage.get(e.storageKey), mime: MIME[e.format], fileName: `${safe}-${e.id.slice(0, 8)}.${EXT[e.format]}` };
};
