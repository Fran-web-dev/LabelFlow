import { Router } from 'express';
import { createProjectSchema, updateProjectSchema } from '@labelflow/shared';
import { handler, param, parse } from '../../lib/http';
import { ctx, requirePermission } from '../../middleware/auth';
import * as projects from './projects.service';

export const projectsRouter = Router();

projectsRouter.get('/', handler((req) => projects.listProjects(ctx(req), typeof req.query.q === 'string' ? req.query.q : undefined)));
projectsRouter.post(
  '/',
  requirePermission('project:create'),
  handler(async (req, res) => {
    res.status(201).json(await projects.createProject(ctx(req), parse(createProjectSchema, req.body)));
  }),
);
projectsRouter.get('/:id', handler((req) => projects.getProject(ctx(req), param(req, 'id'))));
projectsRouter.patch(
  '/:id',
  requirePermission('project:update'),
  handler((req) => projects.updateProject(ctx(req), param(req, 'id'), parse(updateProjectSchema, req.body))),
);
projectsRouter.delete(
  '/:id',
  requirePermission('project:delete'),
  handler(async (req, res) => {
    await projects.deleteProject(ctx(req), param(req, 'id'));
    res.status(204).end();
  }),
);
