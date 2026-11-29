import { can, type Permission } from '@labelflow/shared';
import type { ReactNode } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useRole } from '@/stores/auth';
import { EmptyState } from './ui';

export const Can = ({ permission, children, fallback = null }: { permission: Permission; children: ReactNode; fallback?: ReactNode }) => {
  const role = useRole();
  return <>{can(role, permission) ? children : fallback}</>;
};

export const RequirePermission = ({ permission, children }: { permission: Permission; children: ReactNode }) => (
  <Can permission={permission} fallback={<EmptyState icon={<ShieldAlert className="h-5 w-5" />} title="You don't have access to this page" description="Ask an admin of this organization for the right role." />}>
    {children}
  </Can>
);

export const useCan = (permission: Permission) => can(useRole(), permission);
