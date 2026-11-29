import type { MemberDto, OrganizationDto, Role } from '@labelflow/shared';
import { audit } from '../../lib/audit';
import { badRequest, forbidden, notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { slugify } from '../../lib/slug';

export const memberRole = async (orgId: string, userId: string): Promise<Role> => {
  const m = await prisma.organizationMember.findFirst({
    where: { organizationId: orgId, userId, organization: { deletedAt: null } },
    select: { role: true },
  });
  if (!m) throw notFound('Organization');
  return m.role;
};

export const listOrganizations = async (userId: string): Promise<OrganizationDto[]> => {
  const rows = await prisma.organizationMember.findMany({
    where: { userId, organization: { deletedAt: null } },
    include: {
      organization: {
        include: { _count: { select: { members: true, projects: { where: { deletedAt: null } } } } },
      },
    },
    orderBy: { createdAt: 'asc' },
  });
  return rows.map((m) => ({
    id: m.organization.id,
    name: m.organization.name,
    slug: m.organization.slug,
    role: m.role,
    memberCount: m.organization._count.members,
    projectCount: m.organization._count.projects,
    createdAt: m.organization.createdAt.toISOString(),
  }));
};

export const getOrganization = async (orgId: string, userId: string): Promise<OrganizationDto> => {
  const found = (await listOrganizations(userId)).find((o) => o.id === orgId);
  if (!found) throw notFound('Organization');
  return found;
};

export const createOrganization = async (userId: string, name: string): Promise<OrganizationDto> => {
  const org = await prisma.$transaction(async (tx) => {
    const o = await tx.organization.create({ data: { name, slug: slugify(name) } });
    await tx.organizationMember.create({ data: { organizationId: o.id, userId, role: 'ADMIN' } });
    await audit({ organizationId: o.id, actorId: userId, action: 'organization.created', entityType: 'organization', entityId: o.id, meta: { name } }, tx);
    return o;
  });
  return getOrganization(org.id, userId);
};

export const renameOrganization = async (orgId: string, userId: string, name: string) => {
  if ((await memberRole(orgId, userId)) !== 'ADMIN') throw forbidden();
  await prisma.organization.update({ where: { id: orgId }, data: { name } });
  await audit({ organizationId: orgId, actorId: userId, action: 'organization.renamed', entityType: 'organization', entityId: orgId, meta: { name } });
  return getOrganization(orgId, userId);
};

export const listMembers = async (orgId: string): Promise<MemberDto[]> => {
  const rows = await prisma.organizationMember.findMany({
    where: { organizationId: orgId, user: { deletedAt: null } },
    include: { user: true },
    orderBy: { createdAt: 'asc' },
  });
  return rows.map((m) => ({
    id: m.id,
    userId: m.userId,
    name: m.user.name,
    email: m.user.email,
    role: m.role,
    joinedAt: m.createdAt.toISOString(),
  }));
};

const assertNotLastAdmin = async (orgId: string, memberId: string) => {
  const member = await prisma.organizationMember.findFirst({ where: { id: memberId, organizationId: orgId } });
  if (!member) throw notFound('Member');
  if (member.role === 'ADMIN') {
    const admins = await prisma.organizationMember.count({ where: { organizationId: orgId, role: 'ADMIN' } });
    if (admins <= 1) throw badRequest('An organization needs at least one admin');
  }
  return member;
};

export const updateMemberRole = async (orgId: string, actorId: string, memberId: string, role: Role) => {
  const member = await prisma.organizationMember.findFirst({ where: { id: memberId, organizationId: orgId } });
  if (!member) throw notFound('Member');
  if (member.role === 'ADMIN' && role !== 'ADMIN') await assertNotLastAdmin(orgId, memberId);
  await prisma.organizationMember.update({ where: { id: memberId }, data: { role } });
  await audit({ organizationId: orgId, actorId, action: 'member.role_changed', entityType: 'member', entityId: member.userId, meta: { from: member.role, to: role } });
  return (await listMembers(orgId)).find((m) => m.id === memberId);
};

export const removeMember = async (orgId: string, actorId: string, memberId: string) => {
  const member = await assertNotLastAdmin(orgId, memberId);
  await prisma.$transaction(async (tx) => {
    await tx.annotationTask.updateMany({
      where: { organizationId: orgId, assigneeId: member.userId, status: { in: ['PENDING', 'IN_PROGRESS', 'REJECTED'] } },
      data: { assigneeId: null, lockedById: null, lockedAt: null },
    });
    await tx.taskAssignment.updateMany({
      where: { userId: member.userId, active: true, task: { organizationId: orgId } },
      data: { active: false, endedAt: new Date() },
    });
    await tx.organizationMember.delete({ where: { id: memberId } });
    await audit({ organizationId: orgId, actorId, action: 'member.removed', entityType: 'member', entityId: member.userId }, tx);
  });
};
