import { Router } from 'express';
import { approveSchema, paginationSchema, rejectSchema } from '@labelflow/shared';
import { z } from 'zod';
import { handler, paginate, param, parse } from '../../lib/http';
import { ctx, requirePermission } from '../../middleware/auth';
import * as reviews from './reviews.service';

export const reviewsRouter = Router();
reviewsRouter.use(requirePermission('review:decide'));

reviewsRouter.get(
  '/',
  handler(async (req) => {
    const q = parse(
      paginationSchema.extend({ datasetId: z.string().uuid().optional(), state: z.enum(['pending', 'done']).default('pending') }),
      req.query,
    );
    const { data, total } = await reviews.reviewQueue(ctx(req), q);
    return paginate(data, total, q.page, q.pageSize);
  }),
);
reviewsRouter.post(
  '/:id/approve',
  handler((req) => reviews.approve(ctx(req), param(req, 'id'), parse(approveSchema, req.body ?? {}).comment)),
);
reviewsRouter.post(
  '/:id/reject',
  handler((req) => reviews.reject(ctx(req), param(req, 'id'), parse(rejectSchema, req.body).comment)),
);
