import type { NextFunction, Request, Response } from 'express';
import { can, type Permission } from '@labelflow/shared';
import { forbidden, unauthorized } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { verifyAccessToken } from '../lib/tokens';

export const requireAuth = (req: Request, _res: Response, next: NextFunction): void => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(unauthorized());
  try {
    const payload = verifyAccessToken(header.slice(7));
    req.auth = { userId: payload.sub };
    next();
  } catch {
    next(unauthorized('Invalid or expired access token'));
  }
};

/** Resolves the active organization from the X-Organization-Id header and verifies membership server-side. */
export const requireOrg = (req: Request, _res: Response, next: NextFunction): void => {
  const orgId = req.header('x-organization-id');
  const userId = req.auth?.userId;
  if (!userId) return next(unauthorized());
  if (!orgId || !/^[0-9a-f-]{36}$/i.test(orgId)) return next(forbidden('An organization must be selected'));
  prisma.organizationMember
    .findFirst({
      where: { organizationId: orgId, userId, organization: { deletedAt: null }, user: { deletedAt: null } },
      select: { role: true },
    })
    .then((member) => {
      if (!member) return next(forbidden('You are not a member of this organization'));
      req.org = { id: orgId, role: member.role };
      next();
    })
    .catch(next);
};

export const requirePermission =
  (permission: Permission) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    if (!can(req.org?.role, permission)) return next(forbidden());
    next();
  };

export interface Ctx {
  userId: string;
  orgId: string;
  role: NonNullable<Request['org']>['role'];
}

export const ctx = (req: Request): Ctx => {
  if (!req.auth || !req.org) throw unauthorized();
  return { userId: req.auth.userId, orgId: req.org.id, role: req.org.role };
};

export const userId = (req: Request): string => {
  if (!req.auth) throw unauthorized();
  return req.auth.userId;
};
