import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Router } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { corsOrigins } from './config/env';
import { openapi } from './docs/openapi';
import { requireAuth, requireOrg } from './middleware/auth';
import { errorHandler, notFoundHandler } from './middleware/error';
import { apiLimiter } from './middleware/rate-limit';
import { activityRouter } from './modules/activity/activity.routes';
import { analyticsRouter } from './modules/analytics/analytics.routes';
import { annotationsRouter } from './modules/annotations/annotations.routes';
import { authRouter } from './modules/auth/auth.routes';
import { classesRouter, datasetsRouter, itemsRouter } from './modules/datasets/datasets.routes';
import { datasetExportsRouter, exportsRouter } from './modules/exports/exports.routes';
import { invitationsRouter, organizationsRouter } from './modules/organizations/organizations.routes';
import { projectsRouter } from './modules/projects/projects.routes';
import { reviewsRouter } from './modules/reviews/reviews.routes';
import { searchRouter } from './modules/search/search.routes';
import { tasksRouter } from './modules/tasks/tasks.routes';

export const createApp = () => {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(
    cors({
      origin: (origin, cb) => cb(null, !origin || corsOrigins.includes(origin)),
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Organization-Id'],
    }),
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  const api = Router();
  api.use(apiLimiter);
  api.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  api.get('/openapi.json', (_req, res) => {
    res.json(openapi);
  });
  api.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi, { customSiteTitle: 'LabelFlow API' }));

  api.use('/auth', authRouter);
  api.use('/invitations', invitationsRouter);
  api.use('/organizations', organizationsRouter);

  const scoped = Router();
  scoped.use(requireAuth, requireOrg);
  scoped.use('/projects', projectsRouter);
  scoped.use('/datasets', datasetExportsRouter);
  scoped.use('/datasets', datasetsRouter);
  scoped.use('/classes', classesRouter);
  scoped.use('/items', itemsRouter);
  scoped.use('/annotations', annotationsRouter);
  scoped.use('/tasks', tasksRouter);
  scoped.use('/reviews', reviewsRouter);
  scoped.use('/analytics', analyticsRouter);
  scoped.use('/exports', exportsRouter);
  scoped.use('/activity', activityRouter);
  scoped.use('/search', searchRouter);
  api.use(scoped);

  app.use('/api', api);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};
