import { AlertTriangle, Inbox, Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { Button } from './Button';

export const Spinner = ({ className }: { className?: string }) => <Loader2 className={cn('h-5 w-5 animate-spin text-brand', className)} />;

export const LoadingState = ({ label = 'Loading…', className }: { label?: string; className?: string }) => (
  <div className={cn('flex items-center justify-center gap-3 py-16 text-sm text-muted', className)} role="status">
    <Spinner /> {label}
  </div>
);

export const ErrorState = ({ error, onRetry }: { error: unknown; onRetry?: () => void }) => (
  <div className="flex flex-col items-center gap-3 py-14 text-center" role="alert">
    <AlertTriangle className="h-7 w-7 text-danger" />
    <p className="text-sm text-muted">{errorMessage(error)}</p>
    {onRetry && (
      <Button variant="secondary" size="sm" onClick={onRetry}>
        Try again
      </Button>
    )}
  </div>
);

export const EmptyState = ({ title, description, action, icon }: { title: string; description?: string; action?: ReactNode; icon?: ReactNode }) => (
  <div className="flex flex-col items-center gap-2 py-14 text-center">
    <div className="mb-1 flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-surface/60 text-brand">
      {icon ?? <Inbox className="h-5 w-5" />}
    </div>
    <p className="text-sm font-medium">{title}</p>
    {description && <p className="max-w-sm text-sm text-muted">{description}</p>}
    {action && <div className="mt-3">{action}</div>}
  </div>
);

export const InlineError = ({ error }: { error: unknown }) =>
  error ? <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-red-300">{errorMessage(error)}</p> : null;
