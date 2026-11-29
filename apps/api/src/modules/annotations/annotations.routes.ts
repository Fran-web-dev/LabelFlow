import { Router } from 'express';
import { createAnnotationSchema, paginationSchema, updateAnnotationSchema } from '@labelflow/shared';
import { z } from 'zod';
import { handler, paginate, param, parse } from '../../lib/http';
import { ctx, requirePermission } from '../../middleware/auth';
import * as annotations from './annotations.service';

export const annotationsRouter = Router();

annotationsRouter.get(
  '/',
  handler(async (req) => {
    const q = parse(paginationSchema.extend({ itemId: z.string().uuid().optional(), datasetId: z.string().uuid().optional() }), req.query);
    const { data, total } = await annotations.listAnnotations(ctx(req), q);
    return paginate(data, total, q.page, q.pageSize);
  }),
);
annotationsRouter.post(
  '/',
  requirePermission('task:annotate'),
  handler(async (req, res) => {
    res.status(201).json(await annotations.createAnnotation(ctx(req), parse(createAnnotationSchema, req.body)));
  }),
);
annotationsRouter.patch(
  '/:id',
  requirePermission('task:annotate'),
  handler((req) => annotations.updateAnnotation(ctx(req), param(req, 'id'), parse(updateAnnotationSchema, req.body))),
);
annotationsRouter.delete(
  '/:id',
  requirePermission('task:annotate'),
  handler(async (req, res) => {
    await annotations.deleteAnnotation(ctx(req), param(req, 'id'));
    res.status(204).end();
  }),
);
