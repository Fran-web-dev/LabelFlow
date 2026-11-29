import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { MeDto, OrganizationDto } from '@labelflow/shared';
import { Badge, Button, ErrorState, Field, InlineError, Input, LoadingState, Modal, PageHeader, Panel, RoleBadge, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate } from '@/lib/format';
import { useOrganizations } from '@/lib/queries';
import { useAuth } from '@/stores/auth';

export const OrganizationsPage = () => {
  const orgs = useOrganizations();
  const { orgId, setOrg, setMemberships } = useAuth();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const qc = useQueryClient();
  const navigate = useNavigate();
  const create = useMutation({
    mutationFn: () => api.post<OrganizationDto>('/organizations', { name }),
    onSuccess: async (org) => {
      const me = await api.get<MeDto>('/auth/me');
      setMemberships(me.memberships);
      setOrg(org.id);
      qc.clear();
      toast.success(`Created ${org.name}`);
      setOpen(false);
      setName('');
      navigate('/');
    },
  });
  const switchTo = (id: string) => {
    setOrg(id);
    qc.clear();
    navigate('/');
  };
  return (
    <div>
      <PageHeader
        title="Organizations"
        description="Each organization has its own members, projects and datasets. Data never crosses organizations."
        actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>New organization</Button>}
      />
      {orgs.isLoading ? (
        <LoadingState />
      ) : orgs.error ? (
        <ErrorState error={orgs.error} onRetry={() => orgs.refetch()} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {orgs.data?.map((o) => (
            <Panel key={o.id} className={o.id === orgId ? 'ring-1 ring-brand/50' : ''}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-brand/30 bg-brand/10 text-brand">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-medium">{o.name}</p>
                    <p className="text-xs text-faint">Created {fmtDate(o.createdAt)}</p>
                  </div>
                </div>
                <RoleBadge role={o.role} />
              </div>
              <div className="mt-4 flex items-center justify-between text-sm text-muted">
                <span>
                  {o.memberCount} members · {o.projectCount} projects
                </span>
                {o.id === orgId ? <Badge tone="brand">Current</Badge> : <Button size="sm" variant="secondary" onClick={() => switchTo(o.id)}>Switch</Button>}
              </div>
            </Panel>
          ))}
        </div>
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New organization"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={create.isPending} disabled={name.trim().length < 2} onClick={() => create.mutate()}>Create</Button>
          </>
        }
      >
        <Field label="Name" htmlFor="org-name">
          <Input id="org-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <div className="mt-3">
          <InlineError error={create.error} />
        </div>
      </Modal>
    </div>
  );
};
