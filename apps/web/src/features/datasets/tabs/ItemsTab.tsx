import type { DatasetDto, ItemStatus } from '@labelflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCan } from '@/components/Guard';
import { AnnotatedImage } from '@/components/media/AnnotatedImage';
import { EmptyState, ErrorState, Input, LoadingState, Pagination, Select, StatusBadge, toast } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { fmtBytes, titleCase } from '@/lib/format';
import { useItems } from '@/lib/queries';
import { TextPreview } from '../TextPreview';

export const ItemsTab = ({ dataset, statuses }: { dataset: DatasetDto; statuses: readonly ItemStatus[] }) => {
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const items = useItems(dataset.id, { status, q, page, pageSize: dataset.dataType === 'IMAGE' ? 24 : 20, order: 'asc' });
  const canDelete = useCan('dataset:update');
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/items/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries();
      toast.success('Item removed');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-3">
        <Input className="w-64" placeholder={dataset.dataType === 'IMAGE' ? 'Search file names' : 'Search text'} value={q} onChange={(e) => (setQ(e.target.value), setPage(1))} aria-label="Search items" />
        <Select className="w-44" value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} aria-label="Status">
          <option value="">All statuses</option>
          {statuses.map((s) => (
            <option key={s} value={s}>{titleCase(s)}</option>
          ))}
        </Select>
      </div>
      {items.isLoading ? (
        <LoadingState />
      ) : items.error ? (
        <ErrorState error={items.error} />
      ) : !items.data?.data.length ? (
        <EmptyState title="No items" description={q || status ? 'Try different filters.' : 'Upload files to add items to this dataset.'} />
      ) : (
        <>
          {dataset.dataType === 'IMAGE' ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
              {items.data.data.map((item) => (
                <div key={item.id} className="group panel overflow-hidden">
                  <Link to={item.taskId ? `/tasks/${item.taskId}` : '#'} aria-label={`Open ${item.fileName}`}>
                    <AnnotatedImage itemId={item.id} annotations={item.annotations ?? []} showLabels={false} />
                  </Link>
                  <div className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs">{item.fileName}</p>
                      <p className="truncate text-[11px] text-faint" title={fmtBytes(item.sizeBytes)}>
                        {item.width}×{item.height} · {item.annotationCount} labels
                      </p>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                  {canDelete && (
                    <button onClick={() => remove.mutate(item.id)} className="hidden w-full border-t border-line py-1.5 text-[11px] text-faint hover:text-danger group-hover:block">
                      <Trash2 className="mr-1 inline h-3 w-3" /> Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {items.data.data.map((item) => (
                <div key={item.id} className="panel p-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <Link to={item.taskId ? `/tasks/${item.taskId}` : '#'} className="truncate text-xs text-faint hover:text-brand">{item.fileName}</Link>
                    <div className="flex items-center gap-2">
                      {item.annotations?.filter((a) => a.kind === 'CLASSIFICATION').map((a) => (
                        <span key={a.id} className="chip" style={{ background: `${a.color}26`, color: a.color }}>{a.className}</span>
                      ))}
                      <StatusBadge status={item.status} />
                      {canDelete && (
                        <button onClick={() => remove.mutate(item.id)} aria-label="Remove item" className="text-faint hover:text-danger">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <TextPreview text={item.text ?? ''} annotations={item.annotations ?? []} />
                </div>
              ))}
            </div>
          )}
          <Pagination page={items.data.meta.page} totalPages={items.data.meta.totalPages} total={items.data.meta.total} onPage={setPage} />
        </>
      )}
    </div>
  );
};
