import type { MembershipDto, UserDto } from '@labelflow/shared';
import type { User } from '@prisma/client';
import { prisma, type Tx } from '../../lib/prisma';

export const toUserDto = (u: Pick<User, 'id' | 'email' | 'name' | 'createdAt'>): UserDto => ({
  id: u.id,
  email: u.email,
  name: u.name,
  createdAt: u.createdAt.toISOString(),
});

export const findUserByEmail = (email: string) => prisma.user.findFirst({ where: { email, deletedAt: null } });
export const findUserById = (id: string) => prisma.user.findFirst({ where: { id, deletedAt: null } });

export const listMemberships = async (userId: string, tx: Tx = prisma): Promise<MembershipDto[]> => {
  const rows = await tx.organizationMember.findMany({
    where: { userId, organization: { deletedAt: null } },
    include: { organization: true },
    orderBy: { createdAt: 'asc' },
  });
  return rows.map((m) => ({
    organizationId: m.organizationId,
    organizationName: m.organization.name,
    organizationSlug: m.organization.slug,
    role: m.role,
  }));
};

export const refreshTokens = {
  create: (data: { userId: string; tokenHash: string; familyId: string; expiresAt: Date }, tx: Tx = prisma) =>
    tx.refreshToken.create({ data }),
  findByHash: (tokenHash: string) => prisma.refreshToken.findUnique({ where: { tokenHash } }),
  revokeFamily: (familyId: string, tx: Tx = prisma) =>
    tx.refreshToken.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: new Date() } }),
  revokeAllForUser: (userId: string) =>
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
};
