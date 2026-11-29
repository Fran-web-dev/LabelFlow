import { FolderKanban, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Can } from '@/components/Guard';
import { Button, EmptyState, ErrorState, Input, LoadingState, PageHeader, Panel, ProgressBar } from '@/components/ui';
import { fmtDate, fmtNumber } from '@/lib/format';
import { useProjects } from '@/lib/queries';
import { ProjectFormModal } from './ProjectFormModal';

export const ProjectsPage = () => {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const projects = useProjects(q || undefined);
  return (
    <div>
      <PageHeader
        title="Projects"
        description="Group related datasets and track their progress."
        actions={
          <Can permission="project:create">
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>New project</Button>
          </Can>
        }
      />
      <div className="relative mb-5 max-w-xs">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
        <Input className="pl-9" placeholder="Filter projects" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter projects" />
      </div>
      {projects.isLoading ? (
        <LoadingState />
      ) : projects.error ? (
        <ErrorState error={projects.error} onRetry={() => projects.refetch()} />
      ) : !projects.data?.length ? (
        <EmptyState icon={<FolderKanban className="h-5 w-5" />} title={q ? 'No matching projects' : 'No projects yet'} description="Projects hold datasets for one modeling goal." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.data.map((p) => {
            const pct = p.itemCount ? (p.completedItems / p.itemCount) * 100 : 0;
            return (
              <Link key={p.id} to={`/projects/${p.id}`} className="group">
                <Panel className="h-full transition group-hover:border-brand/40">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-brand/30 bg-brand/10 text-brand">
                      <FolderKanban className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium group-hover:text-brand">{p.name}</p>
                      <p className="mt-0.5 line-clamp-2 text-sm text-muted">{p.description || 'No description'}</p>
                    </div>
                  </div>
                  <div className="mt-5 flex items-center justify-between text-xs text-muted">
                    <span>
                      {p.datasetCount} datasets · {fmtNumber(p.itemCount)} items
                    </span>
                    <span className="tabular-nums">{Math.round(pct)}% approved</span>
                  </div>
                  <ProgressBar className="mt-2" value={pct} />
                  <p className="mt-3 text-[11px] text-faint">
                    By {p.createdBy} · updated {fmtDate(p.updatedAt)}
                  </p>
                </Panel>
              </Link>
            );
          })}
        </div>
      )}
      <ProjectFormModal open={open} onClose={() => setOpen(false)} />
    </div>
  );
};
