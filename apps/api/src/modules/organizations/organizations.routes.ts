import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  createInvitationSchema,
  createOrganizationSchema,
  updateMemberSchema,
} from '@labelflow/shared';
import { handler, param, parse } from '../../lib/http';
import { ctx, requireAuth, requirePermission, userId } from '../../middleware/auth';
import { forbidden } from '../../lib/errors';
import * as orgs from './organizations.service';
import * as invites from './invitations.service';

/** Uses the :id route param as the organization and verifies membership. */
const orgFromParam = (req: Request, _res: Response, next: NextFunction) => {
  const id = req.params.id ?? '';
  orgs
    .memberRole(id, userId(req))
    .then((role) => {
      req.org = { id, role };
      next();
    })
    .catch(() => next(forbidden('You are not a member of this organization')));
};

export const organizationsRouter = Router();
organizationsRouter.use(requireAuth);

organizationsRouter.get('/', handler((req) => orgs.listOrganizations(userId(req))));
organizationsRouter.post(
  '/',
  handler(async (req, res) => {
    const org = await orgs.createOrganization(userId(req), parse(createOrganizationSchema, req.body).name);
    res.status(201).json(org);
  }),
);
organizationsRouter.get('/:id', orgFromParam, handler((req) => orgs.getOrganization(param(req, 'id'), userId(req))));
organizationsRouter.patch(
  '/:id',
  orgFromParam,
  requirePermission('org:manage'),
  handler((req) => orgs.renameOrganization(param(req, 'id'), userId(req), parse(createOrganizationSchema, req.body).name)),
);
organizationsRouter.get(
  '/:id/members',
  orgFromParam,
  requirePermission('members:read'),
  handler((req) => orgs.listMembers(ctx(req).orgId)),
);
organizationsRouter.patch(
  '/:id/members/:memberId',
  orgFromParam,
  requirePermission('members:manage'),
  handler((req) => {
    const c = ctx(req);
    return orgs.updateMemberRole(c.orgId, c.userId, param(req, 'memberId'), parse(updateMemberSchema, req.body).role);
  }),
);
organizationsRouter.delete(
  '/:id/members/:memberId',
  orgFromParam,
  requirePermission('members:manage'),
  handler(async (req, res) => {
    const c = ctx(req);
    await orgs.removeMember(c.orgId, c.userId, param(req, 'memberId'));
    res.status(204).end();
  }),
);
organizationsRouter.get(
  '/:id/invitations',
  orgFromParam,
  requirePermission('members:manage'),
  handler((req) => invites.listInvitations(ctx(req).orgId)),
);
organizationsRouter.post(
  '/:id/invitations',
  orgFromParam,
  requirePermission('members:manage'),
  handler(async (req, res) => {
    const c = ctx(req);
    const input = parse(createInvitationSchema, req.body);
    res.status(201).json(await invites.createInvitation(c.orgId, c.userId, input.email, input.role));
  }),
);
organizationsRouter.delete(
  '/:id/invitations/:invitationId',
  orgFromParam,
  requirePermission('members:manage'),
  handler(async (req, res) => {
    const c = ctx(req);
    await invites.revokeInvitation(c.orgId, c.userId, param(req, 'invitationId'));
    res.status(204).end();
  }),
);

export const invitationsRouter = Router();
invitationsRouter.get(
  '/:token',
  handler((req) => invites.previewInvitation(String(req.params.token))),
);
invitationsRouter.post(
  '/:token/accept',
  requireAuth,
  handler((req) => invites.acceptInvitation(String(req.params.token), userId(req))),
);
