import { Router } from 'express';
import { assignTaskSchema, createTasksSchema, saveAnnotationsSchema, taskQuerySchema, updateTaskSchema } from '@labelflow/shared';
import { z } from 'zod';
import { handler, paginate, param, parse } from '../../lib/http';
import { ctx, requirePermission } from '../../middleware/auth';
import * as tasks from './tasks.service';

export const tasksRouter = Router();

tasksRouter.get(
  '/',
  handler(async (req) => {
    const q = parse(taskQuerySchema, req.query);
    const { data, total } = await tasks.listTasks(ctx(req), q);
    return paginate(data, total, q.page, q.pageSize);
  }),
);
tasksRouter.post(
  '/',
  requirePermission('task:create'),
  handler(async (req, res) => {
    res.status(201).json(await tasks.createTasks(ctx(req), parse(createTasksSchema, req.body)));
  }),
);
tasksRouter.get('/:id', handler((req) => tasks.getTaskDetail(ctx(req), param(req, 'id'))));
tasksRouter.patch(
  '/:id',
  requirePermission('task:assign'),
  handler((req) => tasks.updateTask(ctx(req), param(req, 'id'), parse(updateTaskSchema, req.body))),
);
tasksRouter.post(
  '/:id/assign',
  requirePermission('task:assign'),
  handler((req) => tasks.assignTask(ctx(req), param(req, 'id'), parse(assignTaskSchema, req.body).assigneeId)),
);
tasksRouter.post('/:id/claim', requirePermission('task:annotate'), handler((req) => tasks.claimTask(ctx(req), param(req, 'id'))));
tasksRouter.post('/:id/lock', requirePermission('task:annotate'), handler((req) => tasks.lockTask(ctx(req), param(req, 'id'))));
tasksRouter.delete(
  '/:id/lock',
  handler(async (req, res) => {
    await tasks.unlockTask(ctx(req), param(req, 'id'));
    res.status(204).end();
  }),
);
tasksRouter.put(
  '/:id/annotations',
  requirePermission('task:annotate'),
  handler((req) => {
    const body = parse(saveAnnotationsSchema.omit({ itemId: true }).extend({ itemId: z.string().uuid().optional() }), req.body);
    return tasks.saveAnnotations(ctx(req), param(req, 'id'), body.annotations);
  }),
);
tasksRouter.post('/:id/submit', requirePermission('task:annotate'), handler((req) => tasks.submitTask(ctx(req), param(req, 'id'))));
