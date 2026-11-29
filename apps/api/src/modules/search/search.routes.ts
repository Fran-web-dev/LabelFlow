import { Router } from 'express';
import type { SearchResultDto } from '@labelflow/shared';
import { z } from 'zod';
import { handler, parse } from '../../lib/http';
import { prisma } from '../../lib/prisma';
import { ctx } from '../../middleware/auth';

export const searchRouter = Router();

searchRouter.get(
  '/',
  handler(async (req): Promise<SearchResultDto> => {
    const { q } = parse(z.object({ q: z.string().trim().min(1).max(100) }), req.query);
    const c = ctx(req);
    const contains = { contains: q, mode: 'insensitive' as const };
    const [projects, datasets, members] = await Promise.all([
      prisma.project.findMany({ where: { organizationId: c.orgId, deletedAt: null, name: contains }, select: { id: true, name: true }, take: 5 }),
      prisma.dataset.findMany({
        where: { organizationId: c.orgId, deletedAt: null, project: { deletedAt: null }, name: contains },
        select: { id: true, name: true, dataType: true },
        take: 5,
      }),
      prisma.organizationMember.findMany({
        where: { organizationId: c.orgId, user: { OR: [{ name: contains }, { email: contains }] } },
        select: { user: { select: { id: true, name: true, email: true } } },
        take: 5,
      }),
    ]);
    return { projects, datasets, members: members.map((m) => m.user) };
  }),
);
