import { ArrowLeft, Bell, ChevronDown, Database, FolderKanban, LogOut, Menu, Search, Settings, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { timeAgo } from '@/lib/format';
import { useMembers, useNotifications, useSearch } from '@/lib/queries';
import { useAuth, useCurrentOrg } from '@/stores/auth';
import { Avatar, AvatarStack } from '../ui';
import { describeActivity } from './activity';
import { useQueryClient } from '@tanstack/react-query';

const useOutside = (onOutside: () => void) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onOutside();
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [onOutside]);
  return ref;
};

const SearchBox = () => {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const ref = useOutside(() => setOpen(false));
  const { data } = useSearch(q);
  const navigate = useNavigate();
  const go = (to: string) => {
    setOpen(false);
    setQ('');
    navigate(to);
  };
  const empty = data && !data.projects.length && !data.datasets.length && !data.members.length;
  return (
    <div ref={ref} className="relative hidden w-72 md:block">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
      <input
        className="input h-10 rounded-xl bg-base/60 pl-9"
        placeholder="Search"
        value={q}
        aria-label="Search projects, datasets and people"
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
      />
      {open && q.trim().length > 1 && data && (
        <div className="panel absolute right-0 top-12 z-40 w-full border-line-strong bg-surface p-2 text-sm">
          {empty && <p className="px-2 py-3 text-muted">No results for “{q}”</p>}
          {data.projects.map((p) => (
            <button key={p.id} onClick={() => go(`/projects/${p.id}`)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-white/5">
              <FolderKanban className="h-4 w-4 text-brand" /> {p.name}
            </button>
          ))}
          {data.datasets.map((d) => (
            <button key={d.id} onClick={() => go(`/datasets/${d.id}`)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-white/5">
              <Database className="h-4 w-4 text-accent" /> {d.name}
            </button>
          ))}
          {data.members.map((m) => (
            <button key={m.id} onClick={() => go('/team')} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-white/5">
              <User className="h-4 w-4 text-secondary" /> {m.name} <span className="text-xs text-faint">{m.email}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const SEEN_KEY = 'labelflow.notificationsSeen';

const Notifications = () => {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => localStorage.getItem(SEEN_KEY) ?? '');
  const ref = useOutside(() => setOpen(false));
  const { data = [] } = useNotifications();
  const unread = data.filter((n) => n.createdAt > seen).length;
  const toggle = () => {
    setOpen((o) => !o);
    if (data[0]) {
      localStorage.setItem(SEEN_KEY, data[0].createdAt);
      setSeen(data[0].createdAt);
    }
  };
  return (
    <div ref={ref} className="relative">
      <button onClick={toggle} className="relative rounded-full p-2 text-muted hover:bg-white/5 hover:text-ink" aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`}>
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white shadow-[0_0_8px_rgba(239,68,68,0.7)]">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="panel absolute right-0 top-12 z-40 w-80 border-line-strong bg-surface p-2">
          <p className="px-2 pb-2 pt-1 text-xs font-medium uppercase tracking-wide text-faint">Notifications</p>
          {data.length === 0 && <p className="px-2 py-4 text-sm text-muted">You're all caught up.</p>}
          <ul className="max-h-96 overflow-y-auto">
            {data.map((n) => (
              <li key={n.id} className="rounded-md px-2 py-2 text-sm hover:bg-white/5">
                <Link to={n.entityType === 'task' && n.entityId ? `/tasks/${n.entityId}` : '/'} onClick={() => setOpen(false)} className="block">
                  <p>{describeActivity(n)}</p>
                  <p className="mt-0.5 text-xs text-faint">{timeAgo(n.createdAt)}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

const UserMenu = () => {
  const { user, memberships, orgId, setOrg, clear } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useOutside(() => setOpen(false));
  const navigate = useNavigate();
  const qc = useQueryClient();
  const org = useCurrentOrg();
  if (!user) return null;
  const logout = async () => {
    await api.post('/auth/logout').catch(() => undefined);
    qc.clear();
    clear();
    navigate('/login');
  };
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-white/5" aria-label="Account menu">
        <Avatar name={user.name} />
        <div className="hidden text-left lg:block">
          <p className="text-sm leading-tight">{user.name}</p>
          <p className="text-[11px] leading-tight text-faint">{org?.organizationName}</p>
        </div>
        <ChevronDown className="h-4 w-4 text-faint" />
      </button>
      {open && (
        <div className="panel absolute right-0 top-12 z-40 w-64 border-line-strong bg-surface p-2 text-sm">
          <p className="px-2 pb-1 pt-1 text-xs font-medium uppercase tracking-wide text-faint">Workspace</p>
          {memberships.map((m) => (
            <button
              key={m.organizationId}
              onClick={() => {
                setOrg(m.organizationId);
                qc.clear();
                setOpen(false);
                navigate('/');
              }}
              className={cn('flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left hover:bg-white/5', m.organizationId === orgId && 'text-brand')}
            >
              {m.organizationName}
              {m.organizationId === orgId && <span className="h-1.5 w-1.5 rounded-full bg-brand shadow-glow-sm" />}
            </button>
          ))}
          <div className="my-2 border-t border-line" />
          <Link to="/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-white/5">
            <Settings className="h-4 w-4 text-faint" /> Settings
          </Link>
          <button onClick={logout} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-white/5">
            <LogOut className="h-4 w-4 text-faint" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
};

export const Topbar = ({ title, onMenu }: { title: string; onMenu: () => void }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const nested = location.pathname.split('/').filter(Boolean).length > 1;
  const { data: members = [] } = useMembers();
  const me = useAuth((s) => s.user?.id);
  return (
    <header className="flex h-[72px] shrink-0 items-center gap-3 px-5 lg:px-8">
      <button className="rounded-md p-2 text-muted hover:bg-white/5 lg:hidden" onClick={onMenu} aria-label="Open navigation">
        <Menu className="h-5 w-5" />
      </button>
      {nested && (
        <button onClick={() => navigate(-1)} className="rounded-md p-1.5 text-muted hover:bg-white/5 hover:text-ink" aria-label="Go back">
          <ArrowLeft className="h-5 w-5" />
        </button>
      )}
      <h1 className="truncate text-lg font-medium tracking-tight">{title}</h1>
      <div className="ml-auto flex items-center gap-3">
        <SearchBox />
        <div className="hidden xl:block">
          <AvatarStack names={members.filter((m) => m.userId !== me).map((m) => m.name)} max={3} />
        </div>
        <Notifications />
        <UserMenu />
      </div>
    </header>
  );
};
