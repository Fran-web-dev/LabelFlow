import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export const Panel = ({
  title,
  action,
  children,
  className,
  bodyClassName,
  subtitle,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) => (
  <section className={cn('panel flex flex-col', className)}>
    {(title || action) && (
      <header className="flex items-start justify-between gap-3 px-5 pt-4">
        <div>
          {title && <h2 className="panel-title">{title}</h2>}
          {subtitle && <p className="mt-0.5 text-xs text-faint">{subtitle}</p>}
        </div>
        {action}
      </header>
    )}
    <div className={cn('flex-1 p-5', title && 'pt-3', bodyClassName)}>{children}</div>
  </section>
);

export const PageHeader = ({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const StatCard = ({ label, value, hint, icon, tone = 'brand' }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; tone?: 'brand' | 'success' | 'warning' | 'danger' | 'secondary' }) => {
  const tones = {
    brand: 'text-brand bg-brand/10 border-brand/20',
    success: 'text-success bg-success/10 border-success/20',
    warning: 'text-warning bg-warning/10 border-warning/20',
    danger: 'text-danger bg-danger/10 border-danger/20',
    secondary: 'text-secondary bg-secondary/10 border-secondary/20',
  };
  return (
    <div className="panel flex items-center gap-4 px-4 py-3.5">
      {icon && <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border', tones[tone])}>{icon}</div>}
      <div className="min-w-0">
        <p className="truncate text-xs text-muted">{label}</p>
        <p className="text-xl font-semibold tabular-nums tracking-tight">{value}</p>
        {hint && <p className="truncate text-[11px] text-faint">{hint}</p>}
      </div>
    </div>
  );
};
