import { Router } from 'express';
import { exportSchema } from '@labelflow/shared';
import { handler, param, parse } from '../../lib/http';
import { ctx, requirePermission } from '../../middleware/auth';
import * as exportsService from './exports.service';

export const datasetExportsRouter = Router({ mergeParams: true });
datasetExportsRouter.post(
  '/:id/export',
  requirePermission('dataset:export'),
  handler(async (req, res) => {
    res.status(201).json(await exportsService.createExport(ctx(req), param(req, 'id'), parse(exportSchema, req.body)));
  }),
);
datasetExportsRouter.get('/:id/exports', handler((req) => exportsService.listExports(ctx(req), param(req, 'id'))));

export const exportsRouter = Router();
exportsRouter.get('/:id', handler((req) => exportsService.getExport(ctx(req), param(req, 'id'))));
exportsRouter.get(
  '/:id/download',
  requirePermission('dataset:export'),
  handler(async (req, res) => {
    const file = await exportsService.downloadExport(ctx(req), param(req, 'id'));
    res.setHeader('Content-Type', file.mime);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    file.stream.pipe(res);
  }),
);
