import type { ItemStatus, Priority, Role, TaskStatus } from '@labelflow/shared';
import { ROLE_LABELS } from '@labelflow/shared';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { titleCase } from '@/lib/format';

type Tone = 'slate' | 'brand' | 'success' | 'warning' | 'danger' | 'secondary' | 'primary';
const tones: Record<Tone, string> = {
  slate: 'bg-slate-500/15 text-slate-300 ring-slate-500/25',
  brand: 'bg-brand/15 text-sky-300 ring-brand/30',
  success: 'bg-success/15 text-green-300 ring-success/30',
  warning: 'bg-warning/15 text-amber-300 ring-warning/30',
  danger: 'bg-danger/15 text-red-300 ring-danger/30',
  secondary: 'bg-secondary/15 text-violet-300 ring-secondary/30',
  primary: 'bg-primary/15 text-indigo-300 ring-primary/30',
};

export const Badge = ({ tone = 'slate', children, className }: { tone?: Tone; children: ReactNode; className?: string }) => (
  <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset', tones[tone], className)}>
    {children}
  </span>
);

const statusTone: Record<TaskStatus | ItemStatus, Tone> = {
  PENDING: 'slate',
  UNLABELED: 'slate',
  IN_PROGRESS: 'brand',
  SUBMITTED: 'secondary',
  APPROVED: 'success',
  REJECTED: 'danger',
};
export const StatusBadge = ({ status }: { status: TaskStatus | ItemStatus }) => <Badge tone={statusTone[status]}>{titleCase(status)}</Badge>;

const priorityTone: Record<Priority, Tone> = { LOW: 'slate', MEDIUM: 'brand', HIGH: 'warning', URGENT: 'danger' };
export const PriorityBadge = ({ priority }: { priority: Priority }) => <Badge tone={priorityTone[priority]}>{titleCase(priority)}</Badge>;

const roleTone: Record<Role, Tone> = { ADMIN: 'primary', PROJECT_MANAGER: 'brand', ANNOTATOR: 'success', REVIEWER: 'secondary' };
export const RoleBadge = ({ role }: { role: Role }) => <Badge tone={roleTone[role]}>{ROLE_LABELS[role]}</Badge>;

export const ProgressBar = ({ value, className, tone = 'brand' }: { value: number; className?: string; tone?: 'brand' | 'success' }) => (
  <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-white/5', className)} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
    <div
      className={cn('h-full rounded-full transition-all', tone === 'brand' ? 'bg-gradient-to-r from-brand-strong to-accent shadow-glow-sm' : 'bg-success')}
      style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
    />
  </div>
);
