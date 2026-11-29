import { ClipboardCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RequirePermission } from '@/components/Guard';
import { Avatar, Button, EmptyState, ErrorState, LoadingState, PageHeader, Pagination, Panel, Select, StatusBadge, Table, Td } from '@/components/ui';
import { fmtDateTime, timeAgo } from '@/lib/format';
import { useDatasets, useReviewQueue } from '@/lib/queries';

export const ReviewsPage = () => {
  const [state, setState] = useState<'pending' | 'done'>('pending');
  const [datasetId, setDatasetId] = useState('');
  const [page, setPage] = useState(1);
  const queue = useReviewQueue({ state, datasetId, page, pageSize: 15 });
  const datasets = useDatasets({ pageSize: 100 });
  return (
    <RequirePermission permission="review:decide">
      <PageHeader title="Reviews" description="Inspect submitted work, approve it or request changes with a comment." />
      <Panel>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="flex rounded-lg border border-line p-1">
            <Button size="sm" variant={state === 'pending' ? 'secondary' : 'ghost'} onClick={() => (setState('pending'), setPage(1))}>Awaiting review</Button>
            <Button size="sm" variant={state === 'done' ? 'secondary' : 'ghost'} onClick={() => (setState('done'), setPage(1))}>Reviewed</Button>
          </div>
          <Select className="w-60" value={datasetId} onChange={(e) => (setDatasetId(e.target.value), setPage(1))} aria-label="Dataset">
            <option value="">All datasets</option>
            {datasets.data?.data.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </Select>
          {state === 'pending' && queue.data?.data[0] && (
            <Link to={`/reviews/${queue.data.data[0].id}`} className="ml-auto">
              <Button>Start reviewing</Button>
            </Link>
          )}
        </div>
        {queue.isLoading ? (
          <LoadingState />
        ) : queue.error ? (
          <ErrorState error={queue.error} />
        ) : !queue.data?.data.length ? (
          <EmptyState icon={<ClipboardCheck className="h-5 w-5" />} title={state === 'pending' ? 'The review queue is empty' : 'No reviewed tasks yet'} />
        ) : (
          <>
            <Table head={['Item', 'Dataset', 'Annotator', state === 'pending' ? 'Submitted' : 'Decision', state === 'pending' ? 'Waiting' : 'Comment', '']}>
              {queue.data.data.map((t) => (
                <tr key={t.id} className="hover:bg-white/[0.02]">
                  <Td><Link to={`/reviews/${t.id}`} className="font-medium hover:text-brand">{t.item.fileName}</Link></Td>
                  <Td className="text-muted">{t.dataset.name}</Td>
                  <Td>{t.assignee ? <span className="flex items-center gap-2"><Avatar name={t.assignee.name} size="sm" />{t.assignee.name}</span> : '—'}</Td>
                  <Td>{state === 'pending' ? <span className="text-muted">{fmtDateTime(t.submittedAt)}</span> : <StatusBadge status={t.status} />}</Td>
                  <Td className="max-w-xs truncate text-muted">{state === 'pending' ? (t.submittedAt ? timeAgo(t.submittedAt) : '—') : t.lastReview?.comment || '—'}</Td>
                  <Td className="text-right"><Link to={`/reviews/${t.id}`} className="text-xs text-brand hover:underline">{state === 'pending' ? 'Review' : 'Open'}</Link></Td>
                </tr>
              ))}
            </Table>
            <Pagination page={queue.data.meta.page} totalPages={queue.data.meta.totalPages} total={queue.data.meta.total} onPage={setPage} />
          </>
        )}
      </Panel>
    </RequirePermission>
  );
};
