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
import { makeZip, type ZipEntry } from './zip';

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

const EXT = { JSON: 'json', JSONL: 'jsonl', CSV: 'csv', ZIP: 'zip', YOLO: 'zip', PYTORCH: 'zip' } as const;
const MIME = { JSON: 'application/json', JSONL: 'application/x-ndjson', CSV: 'text/csv', ZIP: 'application/zip', YOLO: 'application/zip', PYTORCH: 'application/zip' } as const;

const trainingArchive = async (
  dataset: { id: string; name: string; dataType: 'IMAGE' | 'TEXT'; taskType: string },
  classes: { id: string; name: string; color: string }[],
  items: SnapshotItem[],
  version: number | null,
  format: 'LABELFLOW' | 'YOLO' | 'PYTORCH',
) => {
  if ((format === 'YOLO' || format === 'PYTORCH') && (dataset.dataType !== 'IMAGE' || dataset.taskType !== 'OBJECT_DETECTION')) {
    throw badRequest(`${format} export requires an image object-detection dataset`);
  }
  if ((format === 'YOLO' || format === 'PYTORCH') && items.length === 0) throw badRequest('There are no approved items to export');
  const rows = await prisma.datasetItem.findMany({ where: { id: { in: items.map((i) => i.id) } }, select: { id: true, storageKey: true } });
  const storageById = new Map(rows.map((row) => [row.id, row.storageKey]));
  const entries: ZipEntry[] = [];
  const records = [];
  const usedClassIds = new Set(items.flatMap((item) => item.annotations.map((annotation) => annotation.classId)));
  const usedClasses = classes.filter((annotationClass) => usedClassIds.has(annotationClass.id));
  if ((format === 'YOLO' || format === 'PYTORCH') && usedClasses.length === 0) throw badRequest(`Approve at least one image with a bounding box before exporting ${format} data`);
  const classIndex = new Map(usedClasses.map((annotationClass, index) => [annotationClass.id, index]));

  if (format === 'PYTORCH') {
    const imageCounts = new Map(usedClasses.map((annotationClass) => [annotationClass.id, 0]));
    for (const item of items) {
      for (const classId of new Set(item.annotations.map((annotation) => annotation.classId))) {
        imageCounts.set(classId, (imageCounts.get(classId) ?? 0) + 1);
      }
    }
    const repeatedClasses = [...imageCounts].filter(([, count]) => count > 1).map(([classId]) => classId);
    const targetValidation = items.length > 1
      ? Math.min(items.length - 1, Math.max(Math.ceil(items.length * 0.2), repeatedClasses.length))
      : 0;
    const validationIds = new Set<string>();
    const validationCounts = new Map(usedClasses.map((annotationClass) => [annotationClass.id, 0]));
    const sortedItems = [...items].sort((a, b) => a.id.localeCompare(b.id));
    const addValidation = (item: SnapshotItem) => {
      validationIds.add(item.id);
      for (const classId of new Set(item.annotations.map((annotation) => annotation.classId))) {
        validationCounts.set(classId, (validationCounts.get(classId) ?? 0) + 1);
      }
    };
    for (const classId of repeatedClasses) {
      const candidate = sortedItems.find((item) =>
        !validationIds.has(item.id)
        && item.annotations.some((annotation) => annotation.classId === classId)
        && [...new Set(item.annotations.map((annotation) => annotation.classId))]
          .every((id) => (imageCounts.get(id) ?? 0) - (validationCounts.get(id) ?? 0) > 1),
      );
      if (candidate && validationIds.size < targetValidation) addValidation(candidate);
    }
    for (const item of sortedItems) {
      if (validationIds.size >= targetValidation) break;
      if (validationIds.has(item.id)) continue;
      const labels = new Set(item.annotations.map((annotation) => annotation.classId));
      if ([...labels].every((id) => (imageCounts.get(id) ?? 0) - (validationCounts.get(id) ?? 0) > 1)) addValidation(item);
    }

    let imageId = 1;
    const buildCocoSplit = async (split: 'train' | 'val', splitItems: SnapshotItem[]) => {
      const images: { id: number; file_name: string; width: number; height: number }[] = [];
      const annotations: { id: number; image_id: number; category_id: number; bbox: number[]; area: number; iscrowd: number }[] = [];
      for (const item of splitItems) {
        const key = storageById.get(item.id);
        if (!key) throw badRequest(`Image file is missing for item ${item.fileName}`);
        if (!item.width || !item.height) throw badRequest(`Image dimensions are missing for item ${item.fileName}`);
        const safeName = item.fileName.replace(/[^\w.-]+/g, '_');
        const extension = /\.[\w]{1,8}$/.exec(safeName)?.[0]?.toLowerCase() ?? '.jpg';
        const fileName = `${item.id}${extension}`;
        const currentImageId = imageId++;
        images.push({ id: currentImageId, file_name: fileName, width: item.width, height: item.height });
        entries.push({ name: `images/${split}/${fileName}`, data: await storage.getBuffer(key) });
        for (const annotation of item.annotations) {
          const category = classIndex.get(annotation.classId);
          if (category === undefined || !annotation.bbox) throw badRequest(`Invalid bounding box on ${item.fileName}`);
          const { x, y, width, height } = annotation.bbox;
          const pixelWidth = width * item.width;
          const pixelHeight = height * item.height;
          annotations.push({
            id: annotations.length + 1,
            image_id: currentImageId,
            category_id: category + 1,
            bbox: [x * item.width, y * item.height, pixelWidth, pixelHeight],
            area: pixelWidth * pixelHeight,
            iscrowd: 0,
          });
        }
      }
      entries.push({
        name: `annotations/instances_${split}.json`,
        data: Buffer.from(JSON.stringify({ images, annotations, categories: usedClasses.map((cls, index) => ({ id: index + 1, name: cls.name, supercategory: 'object' })) }, null, 2)),
      });
      return { images: images.length, annotations: annotations.length };
    };
    const trainItems = items.filter((item) => !validationIds.has(item.id));
    const valItems = items.filter((item) => validationIds.has(item.id));
    const train = await buildCocoSplit('train', trainItems);
    const val = await buildCocoSplit('val', valItems);
    entries.push({ name: 'categories.json', data: Buffer.from(JSON.stringify(usedClasses.map((cls, index) => ({ id: index + 1, name: cls.name })), null, 2)) });
    entries.unshift({
      name: 'README.txt',
      data: Buffer.from([
        'PyTorch/TorchVision object-detection export using COCO-format JSON.',
        'COCO boxes use pixel x, y, width, height. Category ID 0 is reserved as background by TorchVision.',
        `Train: ${train.images} images and ${train.annotations} boxes; validation: ${val.images} images and ${val.annotations} boxes.`,
        `LabelFlow dataset version: ${version ?? 'live snapshot at export time'}.`,
        'This archive is data only. Use the LabelFlow TorchVision training script or your own PyTorch Dataset class.',
        'Very small datasets are useful for checking the pipeline only; add varied reviewed images before relying on model results.',
        '',
      ].join('\n')),
    });
    return makeZip(entries);
  }

  if (format === 'YOLO') {
    const imageCounts = new Map(usedClasses.map((annotationClass) => [annotationClass.id, 0]));
    for (const item of items) {
      for (const classId of new Set(item.annotations.map((annotation) => annotation.classId))) {
        imageCounts.set(classId, (imageCounts.get(classId) ?? 0) + 1);
      }
    }
    const repeatedClasses = [...imageCounts].filter(([, count]) => count > 1).map(([classId]) => classId);
    const targetValidation = items.length > 1
      ? Math.min(items.length - 1, Math.max(Math.ceil(items.length * 0.2), repeatedClasses.length))
      : 0;
    const validationIds = new Set<string>();
    const validationCounts = new Map(usedClasses.map((annotationClass) => [annotationClass.id, 0]));
    const sortedItems = [...items].sort((a, b) => a.id.localeCompare(b.id));
    const addValidation = (item: SnapshotItem) => {
      validationIds.add(item.id);
      for (const classId of new Set(item.annotations.map((annotation) => annotation.classId))) {
        validationCounts.set(classId, (validationCounts.get(classId) ?? 0) + 1);
      }
    };
    for (const classId of repeatedClasses) {
      const candidate = sortedItems.find((item) =>
        !validationIds.has(item.id)
        && item.annotations.some((annotation) => annotation.classId === classId)
        && [...new Set(item.annotations.map((annotation) => annotation.classId))]
          .every((id) => (imageCounts.get(id) ?? 0) - (validationCounts.get(id) ?? 0) > 1),
      );
      if (candidate && validationIds.size < targetValidation) addValidation(candidate);
    }
    for (const item of sortedItems) {
      if (validationIds.size >= targetValidation) break;
      if (validationIds.has(item.id)) continue;
      const labels = new Set(item.annotations.map((annotation) => annotation.classId));
      if ([...labels].every((id) => (imageCounts.get(id) ?? 0) - (validationCounts.get(id) ?? 0) > 1)) addValidation(item);
    }

    for (const item of items) {
      const split = validationIds.has(item.id) ? 'val' : 'train';
      const key = storageById.get(item.id);
      if (!key) throw badRequest(`Image file is missing for item ${item.fileName}`);
      const safeName = item.fileName.replace(/[^\w.-]+/g, '_');
      const extension = /\.[\w]{1,8}$/.exec(safeName)?.[0]?.toLowerCase() ?? '.jpg';
      const basename = `${item.id}${extension}`;
      entries.push({ name: `images/${split}/${basename}`, data: await storage.getBuffer(key) });
      const labels = item.annotations.map((annotation) => {
        const index = classIndex.get(annotation.classId);
        if (index === undefined || !annotation.bbox) throw badRequest(`Invalid bounding box on ${item.fileName}`);
        const { x, y, width, height } = annotation.bbox;
        return `${index} ${(x + width / 2).toFixed(6)} ${(y + height / 2).toFixed(6)} ${width.toFixed(6)} ${height.toFixed(6)}`;
      });
      entries.push({ name: `labels/${split}/${item.id}.txt`, data: Buffer.from(labels.join('\n') + (labels.length ? '\n' : '')) });
    }
    const names = usedClasses.map((annotationClass, index) => `  ${index}: ${JSON.stringify(annotationClass.name)}`).join('\n');
    entries.unshift({
      name: 'data.yaml',
      data: Buffer.from(`path: .\ntrain: images/train\nval: images/val\nnames:\n${names}\n`),
    });
    entries.splice(1, 0, {
      name: 'README.txt',
      data: Buffer.from([
        'Ultralytics YOLO object-detection dataset exported from LabelFlow.',
        'Labels are zero-indexed class IDs followed by normalized x_center y_center width height.',
        `Images: ${items.length}; train: ${items.length - validationIds.size}; validation: ${validationIds.size}.`,
        'Small datasets are useful for checking the pipeline only; add varied reviewed images before evaluating model quality.',
        `LabelFlow dataset version: ${version ?? 'live snapshot at export time'}.`,
        'Install Ultralytics, then run: yolo detect train data=data.yaml model=yolo26n.pt epochs=100 imgsz=640',
        '',
      ].join('\n')),
    });
    return makeZip(entries);
  }

  for (const item of items) {
    let image: string | undefined;
    const key = storageById.get(item.id);
    if (dataset.dataType === 'IMAGE' && key) {
      const safeName = item.fileName.replace(/[^\w.-]+/g, '_');
      image = `images/${item.id}-${safeName}`;
      entries.push({ name: image, data: await storage.getBuffer(key) });
    }
    records.push({
      id: item.id,
      ...(image ? { image } : {}),
      ...(dataset.dataType === 'IMAGE' ? { width: item.width, height: item.height } : { text: item.text ?? '' }),
      annotations: item.annotations.map((annotation) => ({
        classId: annotation.classId,
        label: annotation.className,
        ...(annotation.bbox ? { bbox: toBboxArray(annotation.bbox) } : {}),
        ...(annotation.span ? { start: annotation.span.start, end: annotation.span.end, text: annotation.span.text } : {}),
      })),
    });
  }
  const manifest = {
    format: 'LabelFlow training dataset',
    schemaVersion: 1,
    dataset: { id: dataset.id, name: dataset.name, dataType: dataset.dataType, taskType: dataset.taskType, version },
    createdAt: new Date().toISOString(),
    filters: { approvedOnly: true },
    itemCount: items.length,
    annotationCount: items.reduce((sum, item) => sum + item.annotations.length, 0),
    bboxFormat: dataset.dataType === 'IMAGE' ? 'normalized [x, y, width, height], origin at top-left' : undefined,
    classes: usedClasses.map(({ id, name }) => ({ id, name })),
    dataFile: 'items.jsonl',
    imagesDirectory: dataset.dataType === 'IMAGE' ? 'images/' : undefined,
  };
  entries.unshift({ name: 'manifest.json', data: Buffer.from(JSON.stringify(manifest, null, 2)) });
  entries.splice(1, 0, { name: 'items.jsonl', data: Buffer.from(records.map((record) => JSON.stringify(record)).join('\n') + (records.length ? '\n' : '')) });
  return makeZip(entries);
};

const toDto = (e: Prisma.ExportGetPayload<{ include: { createdBy: { select: { name: true } } } }>): ExportDto => ({
  id: e.id,
  datasetId: e.datasetId,
  format: (e.options as { trainingFormat?: string; trainingPackage?: boolean }).trainingFormat === 'YOLO'
    ? 'YOLO'
    : (e.options as { trainingFormat?: string; trainingPackage?: boolean }).trainingFormat === 'PYTORCH'
      ? 'PYTORCH'
      : (e.options as { trainingPackage?: boolean }).trainingPackage ? 'ZIP' : e.format,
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
  const trainingPackage = input.format === 'ZIP' || input.format === 'YOLO' || input.format === 'PYTORCH' || input.trainingPackage;
  const trainingFormat = input.format === 'YOLO' || input.trainingFormat === 'YOLO'
    ? 'YOLO'
    : input.format === 'PYTORCH' || input.trainingFormat === 'PYTORCH' ? 'PYTORCH' : 'LABELFLOW';
  const downloadFormat: keyof typeof EXT = trainingPackage
    ? (trainingFormat === 'YOLO' ? 'YOLO' : trainingFormat === 'PYTORCH' ? 'PYTORCH' : 'ZIP')
    : input.format === 'ZIP' || input.format === 'YOLO' || input.format === 'PYTORCH' ? 'ZIP' : input.format;
  const dbFormat: 'JSON' | 'JSONL' | 'CSV' = trainingPackage
    ? 'JSON'
    : input.format === 'ZIP' || input.format === 'YOLO' || input.format === 'PYTORCH' ? 'JSON' : input.format;
  const dataset = await getDatasetOrThrow(c.orgId, datasetId);
  const classes = await prisma.annotationClass.findMany({ where: { datasetId, deletedAt: null }, orderBy: { createdAt: 'asc' } });
  if (input.classIds?.some((id) => !classes.some((k) => k.id === id))) throw badRequest('Unknown class in classIds');
  let items = input.version ? await getVersionSnapshot(datasetId, input.version) : await buildSnapshot(datasetId);
  if (input.approvedOnly) items = items.filter((i) => i.status === 'APPROVED');
  if (input.classIds?.length) {
    const keep = new Set(input.classIds);
    items = items.map((i) => ({ ...i, annotations: i.annotations.filter((a) => keep.has(a.classId)) })).filter((i) => i.annotations.length > 0);
  }
  if (trainingPackage && !input.approvedOnly) throw badRequest('Training ZIP exports include approved items only');
  const buf = trainingPackage
    ? await trainingArchive(dataset, classes, items, input.version ?? null, trainingFormat)
    : Buffer.from(serialize(dataset, classes, items, input.format, input.version ?? null), 'utf8');
  const record = await prisma.export.create({
    data: {
      organizationId: c.orgId,
      datasetId,
      format: dbFormat,
      options: { approvedOnly: input.approvedOnly, classIds: input.classIds, version: input.version, trainingPackage, trainingFormat },
      status: 'COMPLETED',
      itemCount: items.length,
      annotationCount: items.reduce((s, i) => s + i.annotations.length, 0),
      sizeBytes: buf.length,
      createdById: c.userId,
    },
  });
  const key = `exports/${c.orgId}/${record.id}.${EXT[downloadFormat]}`;
  try {
    await storage.put(key, buf, MIME[downloadFormat]);
  } catch (e) {
    await prisma.export.update({ where: { id: record.id }, data: { status: 'FAILED' } });
    throw e;
  }
  const saved = await prisma.export.update({
    where: { id: record.id },
    data: { storageKey: key },
    include: { createdBy: { select: { name: true } } },
  });
  await audit({ organizationId: c.orgId, actorId: c.userId, action: 'dataset.exported', entityType: 'dataset', entityId: datasetId, meta: { format: downloadFormat, items: items.length } });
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
  const exportOptions = e.options as { trainingPackage?: boolean; trainingFormat?: string };
  const trainingPackage = exportOptions.trainingPackage === true;
  const format = trainingPackage
    ? exportOptions.trainingFormat === 'YOLO' ? 'YOLO' : exportOptions.trainingFormat === 'PYTORCH' ? 'PYTORCH' : 'ZIP'
    : e.format;
  return { stream: await storage.get(e.storageKey), mime: MIME[format], fileName: `${safe}-${e.id.slice(0, 8)}.${EXT[format]}` };
};
