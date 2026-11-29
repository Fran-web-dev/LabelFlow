import { TASK_STATUSES } from '@labelflow/shared';
import { CheckCircle2, Clock3, Database, FolderKanban, Image as ImageIcon, Layers, ListChecks, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AreaChart } from '@/components/charts/AreaChart';
import { BarChart } from '@/components/charts/BarChart';
import { DonutChart } from '@/components/charts/DonutChart';
import { AnnotatedImage } from '@/components/media/AnnotatedImage';
import { Avatar, EmptyState, ErrorState, LoadingState, Panel, PriorityBadge, ProgressBar, StatCard, StatusBadge } from '@/components/ui';
import { cn } from '@/lib/cn';
import { fmtDate, fmtNumber, fmtPercent, titleCase } from '@/lib/format';
import { useOverview, useProjects, useTasks } from '@/lib/queries';
import { useAuth } from '@/stores/auth';
import { useImageShowcase } from './useImageShowcase';

export const TASK_COLORS: Record<(typeof TASK_STATUSES)[number], string> = {
  PENDING: '#334155',
  IN_PROGRESS: '#38BDF8',
  SUBMITTED: '#8B5CF6',
  APPROVED: '#22C55E',
  REJECTED: '#EF4444',
};

const Showcase = () => {
  const { dataset, items, isLoading, error } = useImageShowcase(10);
  const [selected, setSelected] = useState(0);
  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState error={error} />;
  if (!dataset || items.length === 0)
    return <EmptyState icon={<ImageIcon className="h-5 w-5" />} title="No annotated images yet" description="Upload images to a dataset and annotate them to see them here." />;
  const featured = items[selected] ?? items[0];
  const thumbs = items.slice(0, 4);
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)]">
      <div className="grid grid-cols-2 content-start gap-3">
        {thumbs.map((item, i) => (
          <button
            key={item.id}
            onClick={() => setSelected(i)}
            className={cn('overflow-hidden rounded-lg border-2 transition', selected === i ? 'border-brand shadow-glow-sm' : 'border-transparent opacity-80 hover:opacity-100')}
            aria-label={`Show ${item.fileName}`}
          >
            <AnnotatedImage itemId={item.id} annotations={item.annotations ?? []} showLabels={false} />
          </button>
        ))}
      </div>
      {featured && (
        <Link to={featured.taskId ? `/tasks/${featured.taskId}` : `/datasets/${dataset.id}`} className="block overflow-hidden rounded-xl2 p-1.5 shadow-glow ring-1 ring-brand/40">
          <AnnotatedImage itemId={featured.id} annotations={featured.annotations ?? []} className="rounded-lg" />
          <div className="flex items-center justify-between px-1.5 pb-0.5 pt-2 text-xs text-muted">
            <span className="truncate">{featured.fileName}</span>
            <span>{featured.annotations?.length ?? 0} objects · {titleCase(featured.status)}</span>
          </div>
        </Link>
      )}
    </div>
  );
};

const Gallery = () => {
  const { dataset, items } = useImageShowcase(10);
  const rest = items.slice(4, 10);
  if (!dataset || rest.length === 0) return <EmptyState title="Nothing to show yet" description="Annotated images appear here as your team labels them." />;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {rest.map((item, i) => (
        <Link
          key={item.id}
          to={item.taskId ? `/tasks/${item.taskId}` : `/datasets/${dataset.id}`}
          className={cn('overflow-hidden rounded-lg border-2', i === 0 ? 'border-secondary/80' : i === 1 ? 'border-warning/80' : 'border-transparent')}
        >
          <AnnotatedImage itemId={item.id} annotations={item.annotations ?? []} />
        </Link>
      ))}
    </div>
  );
};

export const OverviewPage = () => {
  const user = useAuth((s) => s.user);
  const overview = useOverview(30);
  const projects = useProjects();
  const pending = useTasks({ status: 'PENDING', pageSize: 5, sort: 'dueDate', order: 'asc' });
  if (overview.isLoading) return <LoadingState />;
  if (overview.error || !overview.data) return <ErrorState error={overview.error} onRetry={() => overview.refetch()} />;
  const o = overview.data;
  const t = o.totals;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">
        Welcome back, <span className="text-ink">{user?.name.split(' ')[0]}</span>. Here is what is happening across your datasets.
      </p>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Datasets" value={fmtNumber(t.datasets)} hint={`${t.projects} projects`} icon={<Database className="h-5 w-5" />} />
        <StatCard label="Data items" value={fmtNumber(t.items)} hint={`${fmtNumber(t.annotations)} annotations`} icon={<Layers className="h-5 w-5" />} tone="secondary" />
        <StatCard label="Annotated items" value={fmtNumber(t.annotatedItems)} hint={`${fmtPercent(o.completionPercent)} approved`} icon={<CheckCircle2 className="h-5 w-5" />} tone="success" />
        <StatCard label="Pending annotations" value={fmtNumber(t.pendingItems)} hint={`${t.openTasks} open tasks`} icon={<Clock3 className="h-5 w-5" />} tone="warning" />
        <StatCard label="Completed tasks" value={fmtNumber(t.completedTasks)} hint="approved by review" icon={<ListChecks className="h-5 w-5" />} />
        <StatCard label="Rejected annotations" value={fmtNumber(t.rejectedTasks)} hint="awaiting correction" icon={<XCircle className="h-5 w-5" />} tone="danger" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <Panel title="Data Annotation" subtitle="Latest annotated images">
          <Showcase />
        </Panel>
        <Panel title="Annotation Activity" subtitle="Annotations created per day, last 30 days">
          <AreaChart data={o.activity} series={[{ key: 'annotations', label: 'Annotations', color: '#38BDF8' }]} height={250} />
        </Panel>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,0.75fr)]">
        <Panel title="Recent Annotations">
          <Gallery />
        </Panel>
        <Panel title="AI Analytics" subtitle="Object classes by count">
          {o.classDistribution.length ? (
            <BarChart bars={o.classDistribution.slice(0, 10).map((c) => ({ label: c.name, value: c.count, hint: `annotations · ${c.dataset}` }))} height={230} />
          ) : (
            <EmptyState title="No annotations yet" />
          )}
        </Panel>
        <Panel title="Annotation Tasks" subtitle="Status distribution">
          <DonutChart
            size={160}
            stacked
            center={fmtPercent(o.completionPercent, 0)}
            sub="approved"
            slices={TASK_STATUSES.map((s) => ({ label: titleCase(s), value: o.taskStatus[s], color: TASK_COLORS[s] }))}
          />
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Panel title="Recent Projects" action={<Link to="/projects" className="text-xs text-brand hover:underline">View all</Link>}>
          {projects.data?.length ? (
            <ul className="space-y-4">
              {projects.data.slice(0, 4).map((p) => (
                <li key={p.id}>
                  <Link to={`/projects/${p.id}`} className="group block">
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 group-hover:text-brand">
                        <FolderKanban className="h-4 w-4 text-faint" /> {p.name}
                      </span>
                      <span className="text-xs tabular-nums text-faint">{p.itemCount ? Math.round((p.completedItems / p.itemCount) * 100) : 0}%</span>
                    </div>
                    <ProgressBar className="mt-2" value={p.itemCount ? (p.completedItems / p.itemCount) * 100 : 0} />
                    <p className="mt-1 text-[11px] text-faint">
                      {p.datasetCount} datasets · {fmtNumber(p.itemCount)} items
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No projects yet" />
          )}
        </Panel>
        <Panel title="Pending Tasks" action={<Link to="/tasks" className="text-xs text-brand hover:underline">View all</Link>}>
          {pending.data?.data.length ? (
            <ul className="divide-y divide-line/70">
              {pending.data.data.map((task) => (
                <li key={task.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                  <Link to={`/tasks/${task.id}`} className="min-w-0 hover:text-brand">
                    <p className="truncate text-sm">{task.item.fileName}</p>
                    <p className="truncate text-[11px] text-faint">
                      {task.dataset.name} · due {fmtDate(task.dueDate)}
                    </p>
                  </Link>
                  <div className="flex shrink-0 items-center gap-2">
                    <PriorityBadge priority={task.priority} />
                    <StatusBadge status={task.status} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No pending tasks" description="Everything has been picked up." />
          )}
        </Panel>
        <Panel title="Team Performance" subtitle="Approval rate from reviewed work">
          {o.annotators.length ? (
            <ul className="space-y-3">
              {o.annotators.slice(0, 5).map((a) => (
                <li key={a.userId} className="flex items-center gap-3">
                  <Avatar name={a.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="truncate">{a.name}</span>
                      <span className="text-xs tabular-nums text-muted">{fmtPercent(a.approvalRate, 0)}</span>
                    </div>
                    <ProgressBar className="mt-1.5" value={a.approvalRate ?? 0} tone="success" />
                    <p className="mt-1 text-[11px] text-faint">
                      {a.annotations} annotations · {a.submitted} submitted · {a.rejected} rejected
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No annotator activity yet" />
          )}
        </Panel>
      </div>
    </div>
  );
};
