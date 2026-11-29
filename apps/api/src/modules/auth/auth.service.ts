import type { AuthResponse, LoginInput, MeDto, RegisterInput } from '@labelflow/shared';
import { env } from '../../config/env';
import { audit } from '../../lib/audit';
import { badRequest, conflict, unauthorized } from '../../lib/errors';
import { hashPassword, verifyPassword } from '../../lib/password';
import { prisma } from '../../lib/prisma';
import { slugify } from '../../lib/slug';
import { hashToken, newId, newOpaqueToken, signAccessToken } from '../../lib/tokens';
import { findUserByEmail, findUserById, listMemberships, refreshTokens, toUserDto } from './auth.repository';
import { acceptInvitationTx, findValidInvitation } from '../organizations/invitations.service';

export interface Session extends AuthResponse {
  refreshToken: string;
  refreshExpiresAt: Date;
}

const DUMMY_HASH = '$2a$12$CwTycUXWue0Thq9StjUM0uJ8.Gk5x8y1nQh7U8JmJYQZ5Hc1t6m2e';

const issue = async (userId: string, familyId = newId()) => {
  const refreshToken = newOpaqueToken();
  const refreshExpiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
  await refreshTokens.create({ userId, tokenHash: hashToken(refreshToken), familyId, expiresAt: refreshExpiresAt });
  return { accessToken: signAccessToken(userId), refreshToken, refreshExpiresAt };
};

const session = async (userId: string, familyId?: string): Promise<Session> => {
  const user = await findUserById(userId);
  if (!user) throw unauthorized();
  const tokens = await issue(userId, familyId);
  return { ...tokens, user: toUserDto(user), memberships: await listMemberships(userId) };
};

export const register = async (input: RegisterInput): Promise<Session> => {
  if (await findUserByEmail(input.email)) throw conflict('An account with this email already exists');
  const invitation = input.inviteToken ? await findValidInvitation(input.inviteToken) : null;
  if (input.inviteToken && !invitation) throw badRequest('This invitation is invalid or has expired');
  if (invitation && invitation.email !== input.email) {
    throw badRequest('This invitation was sent to a different email address');
  }
  const passwordHash = await hashPassword(input.password);

  const userId = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({ data: { email: input.email, name: input.name, passwordHash } });
    if (invitation) {
      await acceptInvitationTx(tx, invitation, user.id);
    } else {
      const name = input.organizationName ?? `${input.name.split(' ')[0]}'s workspace`;
      const org = await tx.organization.create({ data: { name, slug: slugify(name) } });
      await tx.organizationMember.create({ data: { organizationId: org.id, userId: user.id, role: 'ADMIN' } });
      await audit({ organizationId: org.id, actorId: user.id, action: 'organization.created', entityType: 'organization', entityId: org.id, meta: { name } }, tx);
    }
    return user.id;
  });
  return session(userId);
};

export const login = async (input: LoginInput): Promise<Session> => {
  const user = await findUserByEmail(input.email);
  const ok = await verifyPassword(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw unauthorized('Invalid email or password');
  return session(user.id);
};

/** Rotates the refresh token. Reusing an already-rotated token revokes the whole token family. */
export const refresh = async (token: string | undefined): Promise<Session> => {
  if (!token) throw unauthorized('Missing refresh token');
  const stored = await refreshTokens.findByHash(hashToken(token));
  if (!stored) throw unauthorized('Invalid refresh token');
  if (stored.revokedAt) {
    await refreshTokens.revokeFamily(stored.familyId);
    throw unauthorized('Refresh token reuse detected; please sign in again');
  }
  if (stored.expiresAt < new Date()) throw unauthorized('Refresh token expired');

  const claimed = await prisma.refreshToken.updateMany({
    where: { id: stored.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (claimed.count === 0) {
    await refreshTokens.revokeFamily(stored.familyId);
    throw unauthorized('Refresh token reuse detected; please sign in again');
  }
  const next = await session(stored.userId, stored.familyId);
  const created = await refreshTokens.findByHash(hashToken(next.refreshToken));
  await prisma.refreshToken.update({ where: { id: stored.id }, data: { replacedBy: created?.id ?? null } });
  return next;
};

export const logout = async (token: string | undefined): Promise<void> => {
  if (!token) return;
  const stored = await refreshTokens.findByHash(hashToken(token));
  if (stored) await refreshTokens.revokeFamily(stored.familyId);
};

export const me = async (userId: string): Promise<MeDto> => {
  const user = await findUserById(userId);
  if (!user) throw unauthorized();
  return { user: toUserDto(user), memberships: await listMemberships(userId) };
};

export const updateProfile = async (userId: string, name: string) => {
  const user = await prisma.user.update({ where: { id: userId }, data: { name } });
  return toUserDto(user);
};

export const changePassword = async (userId: string, current: string, next: string): Promise<void> => {
  const user = await findUserById(userId);
  if (!user || !(await verifyPassword(current, user.passwordHash))) throw badRequest('Current password is incorrect');
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next) } });
  await refreshTokens.revokeAllForUser(userId);
};
