import { ROLES, ROLE_LABELS, type InvitationDto, type Role } from '@labelflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Copy, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useCan } from '@/components/Guard';
import { Avatar, Badge, Button, EmptyState, ErrorState, Field, InlineError, Input, LoadingState, Modal, PageHeader, Panel, RoleBadge, Select, Table, Td, toast } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { fmtDate } from '@/lib/format';
import { useInvitations, useMembers } from '@/lib/queries';
import { useAuth } from '@/stores/auth';

export const TeamPage = () => {
  const orgId = useAuth((s) => s.orgId);
  const me = useAuth((s) => s.user?.id);
  const canManage = useCan('members:manage');
  const members = useMembers();
  const invites = useInvitations(canManage);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('ANNOTATOR');
  const [created, setCreated] = useState<InvitationDto | null>(null);
  const refresh = () => void qc.invalidateQueries({ queryKey: [orgId] });
  const invite = useMutation({
    mutationFn: () => api.post<InvitationDto>(`/organizations/${orgId}/invitations`, { email, role }),
    onSuccess: (i) => {
      setCreated(i);
      setEmail('');
      refresh();
    },
  });
  const changeRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: Role }) => api.patch(`/organizations/${orgId}/members/${id}`, { role }),
    onSuccess: () => (refresh(), toast.success('Role updated')),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/organizations/${orgId}/members/${id}`),
    onSuccess: () => (refresh(), toast.success('Member removed')),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => api.delete(`/organizations/${orgId}/invitations/${id}`),
    onSuccess: refresh,
    onError: (e) => toast.error(errorMessage(e)),
  });
  const close = () => {
    setOpen(false);
    setCreated(null);
    invite.reset();
  };
  return (
    <div className="space-y-5">
      <PageHeader
        title="Team"
        description="Members and roles of this organization. Permissions are enforced by the API."
        actions={canManage && <Button icon={<UserPlus className="h-4 w-4" />} onClick={() => setOpen(true)}>Invite member</Button>}
      />
      <Panel title="Members">
        {members.isLoading ? (
          <LoadingState />
        ) : members.error ? (
          <ErrorState error={members.error} />
        ) : (
          <Table head={['Member', 'Role', 'Joined', '']}>
            {members.data?.map((m) => (
              <tr key={m.id}>
                <Td>
                  <div className="flex items-center gap-3">
                    <Avatar name={m.name} size="sm" />
                    <div>
                      <p className="text-sm">
                        {m.name} {m.userId === me && <span className="text-xs text-faint">(you)</span>}
                      </p>
                      <p className="text-xs text-faint">{m.email}</p>
                    </div>
                  </div>
                </Td>
                <Td>
                  {canManage ? (
                    <Select className="h-8 w-44 text-xs" value={m.role} onChange={(e) => changeRole.mutate({ id: m.id, role: e.target.value as Role })} aria-label={`Role of ${m.name}`}>
                      {ROLES.map((r) => (
                        <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                      ))}
                    </Select>
                  ) : (
                    <RoleBadge role={m.role} />
                  )}
                </Td>
                <Td className="text-muted">{fmtDate(m.joinedAt)}</Td>
                <Td className="text-right">
                  {canManage && m.userId !== me && (
                    <button onClick={() => remove.mutate(m.id)} className="text-faint hover:text-danger" aria-label={`Remove ${m.name}`}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      {canManage && (
        <Panel title="Invitations">
          {!invites.data?.length ? (
            <EmptyState title="No invitations" />
          ) : (
            <Table head={['Email', 'Role', 'Invited by', 'Status', '']}>
              {invites.data.map((i) => (
                <tr key={i.id}>
                  <Td>{i.email}</Td>
                  <Td><RoleBadge role={i.role} /></Td>
                  <Td className="text-muted">{i.invitedBy}</Td>
                  <Td>
                    {i.acceptedAt ? <Badge tone="success">Accepted</Badge> : new Date(i.expiresAt) < new Date() ? <Badge>Expired</Badge> : <Badge tone="warning">Pending · until {fmtDate(i.expiresAt)}</Badge>}
                  </Td>
                  <Td className="text-right">
                    {!i.acceptedAt && (
                      <button onClick={() => revoke.mutate(i.id)} className="text-xs text-faint hover:text-danger">Revoke</button>
                    )}
                  </Td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
      )}
      <Modal
        open={open}
        onClose={close}
        title="Invite member"
        footer={
          created ? (
            <Button onClick={close}>Done</Button>
          ) : (
            <>
              <Button variant="ghost" onClick={close}>Cancel</Button>
              <Button loading={invite.isPending} onClick={() => invite.mutate()}>Create invitation</Button>
            </>
          )
        }
      >
        {created ? (
          <div className="space-y-3 text-sm">
            <p className="text-muted">Share this one-time link with {created.email}. It expires on {fmtDate(created.expiresAt)}. Email delivery is not configured.</p>
            <div className="flex gap-2">
              <Input readOnly value={created.inviteUrl ?? ''} aria-label="Invite link" />
              <Button
                variant="secondary"
                icon={<Copy className="h-4 w-4" />}
                onClick={() => {
                  void navigator.clipboard.writeText(created.inviteUrl ?? '');
                  toast.success('Link copied');
                }}
              >
                Copy
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <Field label="Email" htmlFor="inv-email">
              <Input id="inv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Role" htmlFor="inv-role">
              <Select id="inv-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                ))}
              </Select>
            </Field>
            <InlineError error={invite.error} />
          </div>
        )}
      </Modal>
    </div>
  );
};
