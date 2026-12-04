import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  createClassSchema,
  createClassesSchema,
  createDatasetSchema,
  createVersionSchema,
  DATA_TYPES,
  ITEM_STATUSES,
  paginationSchema,
  updateClassSchema,
  updateDatasetSchema,
} from '@labelflow/shared';
import { env } from '../../config/env';
import { badRequest } from '../../lib/errors';
import { handler, paginate, param, parse } from '../../lib/http';
import { ctx, requirePermission } from '../../middleware/auth';
import * as datasets from './datasets.service';
import * as items from './items.service';
import * as versions from './versions.service';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 200 },
});

const datasetQuery = paginationSchema.extend({
  projectId: z.string().uuid().optional(),
  dataType: z.enum(DATA_TYPES).optional(),
});
const itemQuery = paginationSchema.extend({ status: z.enum(ITEM_STATUSES).optional() });

export const datasetsRouter = Router();

datasetsRouter.get(
  '/',
  handler(async (req) => {
    const q = parse(datasetQuery, req.query);
    const { data, total } = await datasets.listDatasets(ctx(req), q);
    return paginate(data, total, q.page, q.pageSize);
  }),
);
datasetsRouter.post(
  '/',
  requirePermission('dataset:create'),
  handler(async (req, res) => {
    res.status(201).json(await datasets.createDataset(ctx(req), parse(createDatasetSchema, req.body)));
  }),
);
datasetsRouter.get('/:id', handler((req) => datasets.getDataset(ctx(req), param(req, 'id'))));
datasetsRouter.patch(
  '/:id',
  requirePermission('dataset:update'),
  handler((req) => datasets.updateDataset(ctx(req), param(req, 'id'), parse(updateDatasetSchema, req.body))),
);
datasetsRouter.delete(
  '/:id',
  requirePermission('dataset:delete'),
  handler(async (req, res) => {
    await datasets.deleteDataset(ctx(req), param(req, 'id'));
    res.status(204).end();
  }),
);
datasetsRouter.post(
  '/:id/upload',
  requirePermission('dataset:upload'),
  upload.array('files', 200),
  handler(async (req, res) => {
    const files = Array.isArray(req.files) ? req.files : [];
    if (files.length === 0) throw badRequest('Attach at least one file in the "files" field');
    const result = await items.uploadItems(ctx(req), param(req, 'id'), files);
    res.status(result.created > 0 ? 201 : 422).json(result);
  }),
);
datasetsRouter.get(
  '/:id/items',
  handler(async (req) => {
    const q = parse(itemQuery, req.query);
    const { data, total } = await items.listItems(ctx(req), param(req, 'id'), q);
    return paginate(data, total, q.page, q.pageSize);
  }),
);
datasetsRouter.post(
  '/:id/classes',
  requirePermission('dataset:update'),
  handler(async (req, res) => {
    res.status(201).json(await datasets.createClass(ctx(req), param(req, 'id'), parse(createClassSchema, req.body)));
  }),
);
datasetsRouter.post(
  '/:id/classes/bulk',
  requirePermission('dataset:update'),
  handler(async (req, res) => {
    res.status(201).json(await datasets.createClasses(ctx(req), param(req, 'id'), parse(createClassesSchema, req.body)));
  }),
);
datasetsRouter.get('/:id/versions', handler((req) => versions.listVersions(ctx(req), param(req, 'id'))));
datasetsRouter.post(
  '/:id/versions',
  requirePermission('dataset:update'),
  handler(async (req, res) => {
    const { note } = parse(createVersionSchema, req.body ?? {});
    res.status(201).json(await versions.createVersion(ctx(req), param(req, 'id'), note));
  }),
);

export const classesRouter = Router();
classesRouter.patch(
  '/:id',
  requirePermission('dataset:update'),
  handler((req) => datasets.updateClass(ctx(req), param(req, 'id'), parse(updateClassSchema, req.body))),
);
classesRouter.delete(
  '/:id',
  requirePermission('dataset:update'),
  handler(async (req, res) => {
    await datasets.deleteClass(ctx(req), param(req, 'id'));
    res.status(204).end();
  }),
);

export const itemsRouter = Router();
itemsRouter.get('/:id', handler((req) => items.getItem(ctx(req), param(req, 'id'))));
itemsRouter.get(
  '/:id/file',
  handler(async (req, res) => {
    const file = await items.readItemFile(ctx(req), param(req, 'id'));
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (file.kind === 'text') {
      res.type('text/plain; charset=utf-8').send(file.text);
      return;
    }
    res.type(file.mimeType);
    file.stream.on('error', () => res.destroy());
    file.stream.pipe(res);
  }),
);
itemsRouter.delete(
  '/:id',
  requirePermission('dataset:update'),
  handler(async (req, res) => {
    await items.deleteItem(ctx(req), param(req, 'id'));
    res.status(204).end();
  }),
);
