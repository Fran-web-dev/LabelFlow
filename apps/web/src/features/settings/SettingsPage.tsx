import type { OrganizationDto, UserDto, MeDto } from '@labelflow/shared';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useCan } from '@/components/Guard';
import { Button, Field, InlineError, Input, PageHeader, Panel, RoleBadge, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth, useCurrentOrg } from '@/stores/auth';

export const SettingsPage = () => {
  const { user, setUser, setMemberships, orgId } = useAuth();
  const org = useCurrentOrg();
  const canManageOrg = useCan('org:manage');
  const [name, setName] = useState(user?.name ?? '');
  const [orgName, setOrgName] = useState(org?.organizationName ?? '');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const profile = useMutation({
    mutationFn: () => api.patch<UserDto>('/auth/me', { name }),
    onSuccess: (u) => (setUser(u), toast.success('Profile updated')),
  });
  const password = useMutation({
    mutationFn: () => api.post('/auth/password', { currentPassword: current, newPassword: next }),
    onSuccess: () => {
      setCurrent('');
      setNext('');
      toast.success('Password changed. Other sessions were signed out.');
    },
  });
  const rename = useMutation({
    mutationFn: () => api.patch<OrganizationDto>(`/organizations/${orgId}`, { name: orgName }),
    onSuccess: async () => {
      const me = await api.get<MeDto>('/auth/me');
      setMemberships(me.memberships);
      toast.success('Organization renamed');
    },
  });
  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader title="Settings" />
      <Panel title="Profile">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="s-name">
            <Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Email" htmlFor="s-email">
            <Input id="s-email" value={user?.email ?? ''} readOnly disabled />
          </Field>
        </div>
        <div className="mt-3"><InlineError error={profile.error} /></div>
        <Button className="mt-4" loading={profile.isPending} onClick={() => profile.mutate()}>Save profile</Button>
      </Panel>
      <Panel title="Password">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Current password" htmlFor="s-cur">
            <Input id="s-cur" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </Field>
          <Field label="New password" htmlFor="s-new" hint="At least 8 characters with a letter and a number">
            <Input id="s-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
        </div>
        <div className="mt-3"><InlineError error={password.error} /></div>
        <Button className="mt-4" loading={password.isPending} disabled={!current || !next} onClick={() => password.mutate()}>Change password</Button>
      </Panel>
      <Panel title="Organization" action={org && <RoleBadge role={org.role} />}>
        <Field label="Organization name" htmlFor="s-org">
          <Input id="s-org" value={orgName} onChange={(e) => setOrgName(e.target.value)} disabled={!canManageOrg} />
        </Field>
        <div className="mt-3"><InlineError error={rename.error} /></div>
        {canManageOrg && <Button className="mt-4" loading={rename.isPending} onClick={() => rename.mutate()}>Rename</Button>}
      </Panel>
    </div>
  );
};
