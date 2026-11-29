import { ITEM_STATUSES, type DatasetDto } from '@labelflow/shared';
import { AreaChart } from '@/components/charts/AreaChart';
import { BarChart } from '@/components/charts/BarChart';
import { DonutChart } from '@/components/charts/DonutChart';
import { EmptyState, ErrorState, LoadingState, Panel, StatCard } from '@/components/ui';
import { fmtDuration, fmtPercent, titleCase } from '@/lib/format';
import { useDatasetAnalytics } from '@/lib/queries';
import { AnnotatorTable } from '../../analytics/AnnotatorTable';

const ITEM_COLORS = { UNLABELED: '#334155', IN_PROGRESS: '#38BDF8', SUBMITTED: '#8B5CF6', APPROVED: '#22C55E', REJECTED: '#EF4444' } as const;

export const StatsTab = ({ dataset }: { dataset: DatasetDto }) => {
  const a = useDatasetAnalytics(dataset.id);
  if (a.isLoading) return <LoadingState />;
  if (a.error || !a.data) return <ErrorState error={a.error} />;
  const d = a.data;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label="Completion" value={fmtPercent(d.quality.completionRate)} />
        <StatCard label="Approval rate" value={fmtPercent(d.quality.approvalRate)} tone="success" />
        <StatCard label="Rejection rate" value={fmtPercent(d.quality.rejectionRate)} tone="danger" />
        <StatCard label="Avg. time to review" value={fmtDuration(d.quality.avgReviewSeconds)} tone="secondary" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Panel title="Activity" subtitle="Last 30 days">
          <AreaChart
            data={d.activity}
            series={[
              { key: 'annotations', label: 'Annotations', color: '#38BDF8' },
              { key: 'reviews', label: 'Reviews', color: '#22C55E' },
            ]}
          />
        </Panel>
        <Panel title="Item status">
          <DonutChart slices={ITEM_STATUSES.map((s) => ({ label: titleCase(s), value: d.itemStatus[s], color: ITEM_COLORS[s] }))} center={String(d.items)} sub="items" />
        </Panel>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Annotations by class">
          {d.classDistribution.length ? <BarChart bars={d.classDistribution.map((c) => ({ label: c.name, value: c.count, color: c.color, hint: 'annotations' }))} /> : <EmptyState title="No annotations yet" />}
        </Panel>
        <Panel title="Annotators">
          <AnnotatorTable rows={d.annotators} />
        </Panel>
      </div>
    </div>
  );
};
