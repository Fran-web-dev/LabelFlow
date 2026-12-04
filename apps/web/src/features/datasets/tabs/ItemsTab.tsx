import type { DatasetDto, ItemStatus } from '@labelflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCan } from '@/components/Guard';
import { AnnotatedImage } from '@/components/media/AnnotatedImage';
import { Button, EmptyState, ErrorState, Input, LoadingState, Pagination, Select, StatusBadge, toast } from '@/components/ui';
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
  const canCreateTask = useCan('task:create');
  const qc = useQueryClient();
  const navigate = useNavigate();
  const createTask = useMutation({
    mutationFn: (itemId: string) => api.post<{ created: number }>('/tasks', { datasetId: dataset.id, itemIds: [itemId] }),
    onSuccess: async (_result, itemId) => {
      await qc.invalidateQueries();
      const refreshed = await items.refetch();
      const taskId = refreshed.data?.data.find((item) => item.id === itemId)?.taskId;
      if (taskId) navigate(`/tasks/${taskId}`);
      else toast.error('The task was created, but could not be opened. Refresh the page and try again.');
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const openItem = (itemId: string, taskId: string | null) => {
    if (taskId) navigate(`/tasks/${taskId}`);
    else if (canCreateTask) createTask.mutate(itemId);
    else toast.error('A project manager must create an annotation task for this item first.');
  };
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
                  <button
                    type="button"
                    onClick={() => openItem(item.id, item.taskId)}
                    disabled={!item.taskId && (!canCreateTask || createTask.isPending)}
                    aria-label={`${item.taskId ? 'Open' : canCreateTask ? 'Create annotation task and open' : 'Task not assigned for'} ${item.fileName}`}
                    title={!item.taskId && !canCreateTask ? 'A project manager must create an annotation task first' : undefined}
                    className="block w-full text-left disabled:cursor-not-allowed"
                  >
                    <AnnotatedImage itemId={item.id} annotations={item.annotations ?? []} showLabels={false} />
                  </button>
                  <div className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs">{item.fileName}</p>
                      <p className="truncate text-[11px] text-faint" title={fmtBytes(item.sizeBytes)}>
                        {item.width}×{item.height} · {item.annotationCount} labels
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {!item.taskId && <span className="text-[10px] text-faint">{canCreateTask ? (createTask.isPending ? 'Opening…' : 'Click to annotate') : 'Task needed'}</span>}
                      <StatusBadge status={item.status} />
                    </div>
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
                    {item.taskId ? (
                      <Link to={`/tasks/${item.taskId}`} className="truncate text-xs text-faint hover:text-brand">{item.fileName}</Link>
                    ) : (
                      <span className="truncate text-xs text-faint">{item.fileName}</span>
                    )}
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
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <span className="text-[11px] text-faint">
                      {!item.taskId && !canCreateTask ? 'A project manager must create a task first.' : `${item.annotationCount} labels`}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => openItem(item.id, item.taskId)}
                      disabled={!item.taskId && (!canCreateTask || createTask.isPending)}
                      loading={!item.taskId && createTask.isPending && createTask.variables === item.id}
                      aria-label={`${item.taskId ? 'Annotate text' : canCreateTask ? 'Start labeling' : 'Task needed'}: ${item.fileName}`}
                      title={!item.taskId && !canCreateTask ? 'A project manager must create an annotation task first' : undefined}
                    >
                      {item.taskId ? 'Annotate text' : canCreateTask ? 'Start labeling' : 'Task needed'}
                    </Button>
                  </div>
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
