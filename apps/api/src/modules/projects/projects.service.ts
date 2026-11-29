import type { ProjectDto } from '@labelflow/shared';
import { audit } from '../../lib/audit';
import { notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import type { Ctx } from '../../middleware/auth';

const load = async (orgId: string, where: { id?: string; q?: string }): Promise<ProjectDto[]> => {
  const projects = await prisma.project.findMany({
    where: {
      organizationId: orgId,
      deletedAt: null,
      ...(where.id ? { id: where.id } : {}),
      ...(where.q ? { name: { contains: where.q, mode: 'insensitive' as const } } : {}),
    },
    include: {
      createdBy: { select: { name: true } },
      datasets: { where: { deletedAt: null }, select: { id: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });
  const datasetIds = projects.flatMap((p) => p.datasets.map((d) => d.id));
  const counts = datasetIds.length
    ? await prisma.datasetItem.groupBy({
        by: ['datasetId', 'status'],
        where: { datasetId: { in: datasetIds }, deletedAt: null },
        _count: { _all: true },
      })
    : [];
  return projects.map((p) => {
    const ids = new Set(p.datasets.map((d) => d.id));
    const mine = counts.filter((c) => ids.has(c.datasetId));
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      datasetCount: p.datasets.length,
      itemCount: mine.reduce((s, c) => s + c._count._all, 0),
      completedItems: mine.filter((c) => c.status === 'APPROVED').reduce((s, c) => s + c._count._all, 0),
      createdBy: p.createdBy.name,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    };
  });
};

export const listProjects = (c: Ctx, q?: string) => load(c.orgId, { q });

export const getProject = async (c: Ctx, id: string) => {
  const [p] = await load(c.orgId, { id });
  if (!p) throw notFound('Project');
  return p;
};

export const createProject = async (c: Ctx, input: { name: string; description: string }) => {
  const p = await prisma.project.create({
    data: { organizationId: c.orgId, createdById: c.userId, name: input.name, description: input.description },
  });
  await audit({ organizationId: c.orgId, actorId: c.userId, action: 'project.created', entityType: 'project', entityId: p.id, meta: { name: p.name } });
  return getProject(c, p.id);
};

export const updateProject = async (c: Ctx, id: string, input: { name?: string; description?: string }) => {
  const res = await prisma.project.updateMany({ where: { id, organizationId: c.orgId, deletedAt: null }, data: input });
  if (res.count === 0) throw notFound('Project');
  await audit({ organizationId: c.orgId, actorId: c.userId, action: 'project.updated', entityType: 'project', entityId: id, meta: input });
  return getProject(c, id);
};

export const deleteProject = async (c: Ctx, id: string) => {
  await prisma.$transaction(async (tx) => {
    const now = new Date();
    const res = await tx.project.updateMany({ where: { id, organizationId: c.orgId, deletedAt: null }, data: { deletedAt: now } });
    if (res.count === 0) throw notFound('Project');
    await tx.dataset.updateMany({ where: { projectId: id, organizationId: c.orgId, deletedAt: null }, data: { deletedAt: now } });
    await audit({ organizationId: c.orgId, actorId: c.userId, action: 'project.deleted', entityType: 'project', entityId: id }, tx);
  });
};
