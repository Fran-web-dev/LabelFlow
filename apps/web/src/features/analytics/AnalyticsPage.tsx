import { ITEM_STATUSES, TASK_STATUSES, can } from '@labelflow/shared';
import { Info } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { describeActivity } from '@/components/layout/activity';
import { AreaChart } from '@/components/charts/AreaChart';
import { BarChart } from '@/components/charts/BarChart';
import { DonutChart } from '@/components/charts/DonutChart';
import { Avatar, Button, EmptyState, ErrorState, LoadingState, PageHeader, Pagination, Panel, ProgressBar, Select, StatCard } from '@/components/ui';
import { fmtDateTime, fmtDuration, fmtNumber, fmtPercent, titleCase } from '@/lib/format';
import { useActivity, useOverview } from '@/lib/queries';
import { useRole } from '@/stores/auth';
import { TASK_COLORS } from '../dashboard/OverviewPage';
import { AnnotatorTable } from './AnnotatorTable';

const ITEM_COLORS = { UNLABELED: '#334155', IN_PROGRESS: '#38BDF8', SUBMITTED: '#8B5CF6', APPROVED: '#22C55E', REJECTED: '#EF4444' } as const;

const ActivityLog = () => {

  
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const log = useActivity({ page, pageSize: 15, action });
  return (
    <Panel
      title="Activity history"
      subtitle="Audit log of important operations"
      action={
        <Select className="h-8 w-40 text-xs" value={action} onChange={(e) => (setAction(e.target.value), setPage(1))} aria-label="Filter activity">
          <option value="">All events</option>
          <option value="dataset">Datasets</option>
          <option value="task">Tasks</option>
          <option value="review">Reviews</option>
          <option value="member">Members</option>
          <option value="project">Projects</option>
        </Select>
      }
    >
      {log.isLoading ? (
        <LoadingState />
      ) : log.error ? (
        <ErrorState error={log.error} />
      ) : !log.data?.data.length ? (
        <EmptyState title="No activity" />
      ) : (
        <>
          <ul className="divide-y divide-line/70">
            {log.data.data.map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-2.5">
                <Avatar name={a.actor?.name ?? '?'} size="sm" />
                <p className="min-w-0 flex-1 truncate text-sm">{describeActivity(a)}</p>
                <span className="shrink-0 text-xs text-faint">{fmtDateTime(a.createdAt)}</span>
              </li>
            ))}
          </ul>
          <Pagination page={log.data.meta.page} totalPages={log.data.meta.totalPages} total={log.data.meta.total} onPage={setPage} />
        </>
      )}
    </Panel>
  );
};

export const AnalyticsPage = () => {
  const [days, setDays] = useState(30);
  const role = useRole();
  const a = useOverview(days);
  if (a.isLoading) return <LoadingState />;
  if (a.error || !a.data) return <ErrorState error={a.error} onRetry={() => a.refetch()} />;
  const o = a.data;
  const q = o.quality;
  return (
    <div className="space-y-5">
      <PageHeader
        title="Analytics"
        description="Every number on this page is computed from the database."
        actions={
          <div className="flex gap-1 rounded-lg border border-line p-1">
            {[7, 30, 90].map((d) => (
              <Button key={d} size="sm" variant={days === d ? 'secondary' : 'ghost'} onClick={() => setDays(d)}>
                {d}d
              </Button>
            ))}
          </div>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatCard label="Completion" value={fmtPercent(o.completionPercent)} hint={`${fmtNumber(o.itemStatus.APPROVED)} of ${fmtNumber(o.totals.items)} items approved`} />
        <StatCard label="Approval rate" value={fmtPercent(q.approvalRate)} hint={`${q.reviewedCount} review decisions`} tone="success" />
        <StatCard label="Rejection rate" value={fmtPercent(q.rejectionRate)} tone="danger" />
        <StatCard label="Avg. time to review" value={fmtDuration(q.avgReviewSeconds)} hint="submission → decision" tone="secondary" />
        <StatCard label="Annotations" value={fmtNumber(o.totals.annotations)} />
        <StatCard label="Open tasks" value={fmtNumber(o.totals.openTasks)} tone="warning" />
      </div>
      <div className="flex items-start gap-2 rounded-lg border border-line bg-surface/40 px-4 py-3 text-xs text-muted">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
        <span>
          <span className="text-ink">Inter-annotator agreement (Cohen's κ): not available.</span> {q.interAnnotatorAgreement.reason} Approval rate reflects reviewer decisions; it is not a verified accuracy measure.
        </span>
      </div>
      <Panel title="Annotation activity over time">
        <AreaChart
          data={o.activity}
          height={240}
          series={[
            { key: 'annotations', label: 'Annotations', color: '#38BDF8' },
            { key: 'submissions', label: 'Submissions', color: '#8B5CF6' },
            { key: 'reviews', label: 'Reviews', color: '#22C55E' },
          ]}
        />
      </Panel>
      <div className="grid gap-5 xl:grid-cols-3">
        <Panel title="Task distribution">
          <DonutChart slices={TASK_STATUSES.map((s) => ({ label: titleCase(s), value: o.taskStatus[s], color: TASK_COLORS[s] }))} center={fmtNumber(Object.values(o.taskStatus).reduce((s, n) => s + n, 0))} sub="tasks" />
        </Panel>
        <Panel title="Annotation status distribution">
          <DonutChart slices={ITEM_STATUSES.map((s) => ({ label: titleCase(s), value: o.itemStatus[s], color: ITEM_COLORS[s] }))} center={fmtNumber(o.totals.items)} sub="items" />
        </Panel>
        <Panel title="Annotation classes by count" subtitle="Counts across image and text datasets">
          {o.classDistribution.length ? <BarChart bars={o.classDistribution.slice(0, 10).map((c) => ({ label: c.name, value: c.count, color: c.color, hint: c.dataset }))} /> : <EmptyState title="No annotations yet" />}
        </Panel>
      </div>
      <Panel title="Dataset progress">
        {o.datasetProgress.length ? (
          <ul className="grid gap-x-8 gap-y-4 md:grid-cols-2">
            {o.datasetProgress.map((d) => (
              <li key={d.id}>
                <div className="flex items-center justify-between text-sm">
                  <Link to={`/datasets/${d.id}?tab=stats`} className="truncate hover:text-brand">{d.name}</Link>
                  <span className="text-xs tabular-nums text-muted">
                    {d.approved}/{d.items} approved · {d.annotated} annotated
                  </span>
                </div>
                <ProgressBar className="mt-2" value={d.items ? (d.approved / d.items) * 100 : 0} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No datasets" />
        )}
      </Panel>
      <Panel title="Annotator productivity">
        <AnnotatorTable rows={o.annotators} />
      </Panel>
      {can(role, 'activity:read') && <ActivityLog />}
    </div>
  );
};
