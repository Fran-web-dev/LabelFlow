import { can, PRIORITIES, TASK_STATUSES, type TaskDto } from '@labelflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ListChecks } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useCan } from '@/components/Guard';
import { Avatar, Button, EmptyState, ErrorState, Input, LoadingState, PageHeader, Pagination, Panel, PriorityBadge, Select, StatusBadge, Table, Td, toast } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { fmtDate, titleCase } from '@/lib/format';
import { useDatasets, useMembers, useTasks } from '@/lib/queries';
import { useAuth } from '@/stores/auth';

export const TasksPage = () => {
  const [params, setParams] = useSearchParams();
  const canAssign = useCan('task:assign');
  const canViewAll = useCan('task:viewAll');
  const canAnnotate = useCan('task:annotate');
  const me = useAuth((s) => s.user?.id);
  const status = params.get('status') ?? '';
  const datasetId = params.get('datasetId') ?? '';
  const priority = params.get('priority') ?? '';
  const scope = params.get('scope') ?? (canViewAll ? 'all' : 'mine');
  const q = params.get('q') ?? '';
  const [page, setPage] = useState(1);
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
    setPage(1);
  };
  const tasks = useTasks({ status, datasetId, priority, q, mine: scope === 'mine' ? true : undefined, page, pageSize: 15, sort: 'createdAt', order: 'asc' });
  const datasets = useDatasets({ pageSize: 100 });
  const members = useMembers();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const refresh = () => void qc.invalidateQueries();
  const assign = useMutation({
    mutationFn: ({ id, assigneeId }: { id: string; assigneeId: string | null }) => api.post(`/tasks/${id}/assign`, { assigneeId }),
    onSuccess: () => (refresh(), toast.success('Task assigned')),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) => api.patch(`/tasks/${id}`, body),
    onSuccess: refresh,
    onError: (e) => toast.error(errorMessage(e)),
  });
  const claim = useMutation({
    mutationFn: (id: string) => api.post<TaskDto>(`/tasks/${id}/claim`),
    onSuccess: (t) => {
      refresh();
      navigate(`/tasks/${t.id}`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const annotators = (members.data ?? []).filter((m) => can(m.role, 'task:annotate'));
  const editable = (t: TaskDto) => ['PENDING', 'IN_PROGRESS', 'REJECTED'].includes(t.status);

  return (
    <div>
      <PageHeader title="Annotation Tasks" description="Track, assign and work on annotation tasks. Lifecycle: Pending → In progress → Submitted → Approved / Rejected." />
      <Panel>
        <div className="mb-4 flex flex-wrap gap-3">
          <div className="flex rounded-lg border border-line p-1">
            {(canViewAll ? ['all', 'mine'] : ['mine', 'available']).map((s) => (
              <Button key={s} size="sm" variant={scope === s ? 'secondary' : 'ghost'} onClick={() => set('scope', s)}>
                {s === 'all' ? 'All tasks' : s === 'mine' ? 'Assigned to me' : 'Available'}
              </Button>
            ))}
          </div>
          <Input className="w-52" placeholder="Search items" value={q} onChange={(e) => set('q', e.target.value)} aria-label="Search tasks" />
          <Select className="w-44" value={status} onChange={(e) => set('status', e.target.value)} aria-label="Status">
            <option value="">All statuses</option>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>{titleCase(s)}</option>
            ))}
          </Select>
          <Select className="w-36" value={priority} onChange={(e) => set('priority', e.target.value)} aria-label="Priority">
            <option value="">Any priority</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>{titleCase(p)}</option>
            ))}
          </Select>
          <Select className="w-60" value={datasetId} onChange={(e) => set('datasetId', e.target.value)} aria-label="Dataset">
            <option value="">All datasets</option>
            {datasets.data?.data.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </Select>
        </div>
        {tasks.isLoading ? (
          <LoadingState />
        ) : tasks.error ? (
          <ErrorState error={tasks.error} onRetry={() => tasks.refetch()} />
        ) : !tasks.data?.data.length ? (
          <EmptyState icon={<ListChecks className="h-5 w-5" />} title="No tasks match" description={canAssign ? 'Create tasks from a dataset’s Tasks tab.' : 'New tasks appear here when they are assigned to you.'} />
        ) : (
          <>
            <Table head={['Item', 'Dataset', 'Status', 'Priority', 'Assignee', 'Due', '']}>
              {tasks.data.data
                .filter((t) => scope !== 'available' || !t.assignee)
                .map((t) => (
                  <tr key={t.id} className="hover:bg-white/[0.02]">
                    <Td>
                      <Link to={`/tasks/${t.id}`} className="font-medium hover:text-brand">{t.item.fileName}</Link>
                      {t.lockedBy && <p className="text-[11px] text-warning">Editing: {t.lockedBy.name}</p>}
                      {t.lastReview?.decision === 'REJECTED' && t.status === 'REJECTED' && <p className="max-w-xs truncate text-[11px] text-red-300">“{t.lastReview.comment}”</p>}
                    </Td>
                    <Td className="text-muted">{t.dataset.name}</Td>
                    <Td><StatusBadge status={t.status} /></Td>
                    <Td>
                      {canAssign && editable(t) ? (
                        <Select className="h-8 w-28 text-xs" value={t.priority} onChange={(e) => update.mutate({ id: t.id, body: { priority: e.target.value } })} aria-label="Priority">
                          {PRIORITIES.map((p) => (
                            <option key={p} value={p}>{titleCase(p)}</option>
                          ))}
                        </Select>
                      ) : (
                        <PriorityBadge priority={t.priority} />
                      )}
                    </Td>
                    <Td>
                      {canAssign && editable(t) ? (
                        <Select className="h-8 w-40 text-xs" value={t.assignee?.id ?? ''} onChange={(e) => assign.mutate({ id: t.id, assigneeId: e.target.value || null })} aria-label="Assignee">
                          <option value="">Unassigned</option>
                          {annotators.map((m) => (
                            <option key={m.userId} value={m.userId}>{m.name}</option>
                          ))}
                        </Select>
                      ) : t.assignee ? (
                        <span className="flex items-center gap-2 text-sm"><Avatar name={t.assignee.name} size="sm" />{t.assignee.name}</span>
                      ) : (
                        <span className="text-faint">Unassigned</span>
                      )}
                    </Td>
                    <Td className={new Date(t.dueDate ?? 8.64e15) < new Date() && editable(t) ? 'whitespace-nowrap text-red-300' : 'whitespace-nowrap text-muted'}>{fmtDate(t.dueDate)}</Td>
                    <Td className="text-right">
                      {!t.assignee && t.status === 'PENDING' && canAnnotate ? (
                        <Button size="sm" variant="secondary" loading={claim.isPending && claim.variables === t.id} onClick={() => claim.mutate(t.id)}>Claim</Button>
                      ) : (
                        <Link to={`/tasks/${t.id}`} className="text-xs text-brand hover:underline">
                          {editable(t) && (t.assignee?.id === me || canAssign) ? 'Annotate' : 'Open'}
                        </Link>
                      )}
                    </Td>
                  </tr>
                ))}
            </Table>
            <Pagination page={tasks.data.meta.page} totalPages={tasks.data.meta.totalPages} total={tasks.data.meta.total} onPage={setPage} />
          </>
        )}
      </Panel>
    </div>
  );
};
