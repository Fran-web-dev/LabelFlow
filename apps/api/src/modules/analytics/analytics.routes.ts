import { Router } from 'express';
import { z } from 'zod';
import { handler, param, parse } from '../../lib/http';
import { ctx } from '../../middleware/auth';
import * as analytics from './analytics.service';

const query = z.object({ days: z.coerce.number().int().min(7).max(180).default(30) });

export const analyticsRouter = Router();
analyticsRouter.get('/overview', handler((req) => analytics.overview(ctx(req), parse(query, req.query).days)));
analyticsRouter.get(
  '/datasets/:id',
  handler((req) => analytics.datasetAnalytics(ctx(req), param(req, 'id'), parse(query, req.query).days)),
);
