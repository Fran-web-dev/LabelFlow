import type { InvitationDto, Role } from '@labelflow/shared';
import type { Invitation } from '@prisma/client';
import { env } from '../../config/env';
import { audit } from '../../lib/audit';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { prisma, type Tx } from '../../lib/prisma';
import { hashToken, newOpaqueToken } from '../../lib/tokens';

const INVITE_DAYS = 7;

const toDto = (i: Invitation & { invitedBy: { name: string } }, token?: string): InvitationDto => ({
  id: i.id,
  email: i.email,
  role: i.role,
  expiresAt: i.expiresAt.toISOString(),
  acceptedAt: i.acceptedAt?.toISOString() ?? null,
  createdAt: i.createdAt.toISOString(),
  invitedBy: i.invitedBy.name,
  ...(token ? { inviteUrl: `${env.APP_URL}/invite/${token}` } : {}),
});

export const findValidInvitation = (token: string) =>
  prisma.invitation.findFirst({
    where: { tokenHash: hashToken(token), acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
    include: { organization: true },
  });

export const acceptInvitationTx = async (tx: Tx, invitation: Invitation, userId: string): Promise<void> => {
  const claimed = await tx.invitation.updateMany({
    where: { id: invitation.id, acceptedAt: null, revokedAt: null },
    data: { acceptedAt: new Date() },
  });
  if (claimed.count === 0) throw conflict('This invitation has already been used');
  await tx.organizationMember.upsert({
    where: { organizationId_userId: { organizationId: invitation.organizationId, userId } },
    create: { organizationId: invitation.organizationId, userId, role: invitation.role },
    update: {},
  });
  await audit(
    { organizationId: invitation.organizationId, actorId: userId, action: 'member.joined', entityType: 'member', entityId: userId, meta: { role: invitation.role } },
    tx,
  );
};

export const createInvitation = async (orgId: string, actorId: string, email: string, role: Role) => {
  const existingMember = await prisma.organizationMember.findFirst({
    where: { organizationId: orgId, user: { email, deletedAt: null } },
  });
  if (existingMember) throw conflict('This person is already a member');
  const token = newOpaqueToken();
  const invitation = await prisma.$transaction(async (tx) => {
    await tx.invitation.updateMany({
      where: { organizationId: orgId, email, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    const inv = await tx.invitation.create({
      data: {
        organizationId: orgId,
        email,
        role,
        tokenHash: hashToken(token),
        invitedById: actorId,
        expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000),
      },
      include: { invitedBy: { select: { name: true } } },
    });
    await audit({ organizationId: orgId, actorId, action: 'invitation.created', entityType: 'invitation', entityId: inv.id, meta: { email, role } }, tx);
    return inv;
  });
  return toDto(invitation, token);
};

export const listInvitations = async (orgId: string) => {
  const rows = await prisma.invitation.findMany({
    where: { organizationId: orgId, revokedAt: null },
    include: { invitedBy: { select: { name: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  return rows.map((r) => toDto(r));
};

export const revokeInvitation = async (orgId: string, actorId: string, id: string) => {
  const res = await prisma.invitation.updateMany({
    where: { id, organizationId: orgId, acceptedAt: null, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (res.count === 0) throw notFound('Invitation');
  await audit({ organizationId: orgId, actorId, action: 'invitation.revoked', entityType: 'invitation', entityId: id });
};

export const previewInvitation = async (token: string) => {
  const inv = await findValidInvitation(token);
  if (!inv) throw notFound('Invitation');
  const userExists = !!(await prisma.user.findFirst({ where: { email: inv.email, deletedAt: null }, select: { id: true } }));
  return { email: inv.email, role: inv.role, organizationName: inv.organization.name, expiresAt: inv.expiresAt.toISOString(), userExists };
};

export const acceptInvitation = async (token: string, userId: string) => {
  const inv = await findValidInvitation(token);
  if (!inv) throw notFound('Invitation');
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.email !== inv.email) throw badRequest('This invitation was sent to a different email address');
  await prisma.$transaction((tx) => acceptInvitationTx(tx, inv, userId));
  return { organizationId: inv.organizationId };
};
