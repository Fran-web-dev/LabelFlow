import { can, type Permission } from '@labelflow/shared';
import {
  BarChart3,
  Building2,
  ClipboardCheck,
  Database,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { useRole } from '@/stores/auth';

const NAV: { to: string; label: string; icon: LucideIcon; permission?: Permission }[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/organizations', label: 'Organizations', icon: Building2 },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/datasets', label: 'Datasets', icon: Database },
  { to: '/tasks', label: 'Annotation Tasks', icon: ListChecks },
  { to: '/reviews', label: 'Reviews', icon: ClipboardCheck, permission: 'review:decide' },
  { to: '/analytics', label: 'Analytics', icon: BarChart3, permission: 'analytics:read' },
  { to: '/team', label: 'Team', icon: Users },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export const Logo = ({ className }: { className?: string }) => (
  <div className={cn('flex items-center gap-2.5', className)}>
    <img src="/logo.svg" alt="" className="h-7 w-7 drop-shadow-[0_0_10px_rgba(34,211,238,0.55)]" />
    <span className="text-[19px] font-semibold tracking-tight">LabelFlow</span>
  </div>
);

export const Sidebar = ({ onNavigate }: { onNavigate?: () => void }) => {
  const role = useRole();
  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-line px-4 py-6">
      <Logo className="px-2" />
      <nav className="mt-9 flex flex-col gap-1" aria-label="Main">
        {NAV.filter((n) => !n.permission || can(role, n.permission)).map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition',
                isActive ? 'bg-white/[0.07] text-ink shadow-[inset_0_0_0_1px_rgba(255,255,255,0.04)]' : 'text-muted hover:bg-white/[0.04] hover:text-ink',
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon className={cn('h-[18px] w-[18px]', isActive ? 'text-brand' : 'text-faint group-hover:text-muted')} strokeWidth={1.75} />
                {label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="glow-line mx-auto mt-8 h-[2px] w-24 rounded-full" aria-hidden />
      <div className="mt-auto rounded-xl border border-line bg-surface/40 p-3 text-xs text-faint">
        <p className="font-medium text-muted">Raw data → Export</p>
        <p className="mt-1 leading-relaxed">Upload, annotate, review and export training-ready datasets.</p>
      </div>
    </aside>
  );
};
