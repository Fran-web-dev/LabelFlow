import { annotationKindForTaskType, TASK_TYPE_LABELS, type DatasetItemDto, type TaskDetailDto, type TaskDto } from '@labelflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronLeft, ChevronRight, Lock, Save, Send, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useCan } from '@/components/Guard';
import { Button, ErrorState, InlineError, LoadingState, Modal, Panel, PriorityBadge, Select, StatusBadge, Textarea, toast } from '@/components/ui';
import { api, errorMessage, HttpError } from '@/lib/api';
import { cn } from '@/lib/cn';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { useTask } from '@/lib/queries';
import { useAuth } from '@/stores/auth';
import { AuthImage } from '@/components/media/AuthImage';
import { fromDto, toInput, type DraftAnnotation } from './draft';
import { ImageAnnotator } from './ImageAnnotator';
import { TextAnnotator } from './TextAnnotator';

type LockState = { state: 'none' } | { state: 'held' } | { state: 'blocked'; message: string };

const useTaskLock = (task: TaskDetailDto | undefined, wanted: boolean) => {
  const [lock, setLock] = useState<LockState>({ state: 'none' });
  const id = task?.id;
  useEffect(() => {
    if (!id || !wanted) {
      setLock({ state: 'none' });
      return;
    }
    let alive = true;
    const acquire = () =>
      api
        .post(`/tasks/${id}/lock`)
        .then(() => alive && setLock({ state: 'held' }))
        .catch((e: unknown) => alive && setLock({ state: 'blocked', message: errorMessage(e) }));
    void acquire();
    const timer = window.setInterval(acquire, 4 * 60_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
      void api.delete(`/tasks/${id}/lock`).catch(() => undefined);
    };
  }, [id, wanted]);
  return lock;
};

const ClassificationPicker = ({ task, draft, setDraft, readOnly }: { task: TaskDetailDto; draft: DraftAnnotation[]; setDraft: (d: DraftAnnotation[]) => void; readOnly: boolean }) => {
  const multi = task.dataset.taskType === 'IMAGE_CLASSIFICATION';
  const chosen = new Set(draft.map((d) => d.classId));
  const toggle = (classId: string) => {
    if (readOnly) return;
    if (chosen.has(classId)) setDraft(draft.filter((d) => d.classId !== classId));
    else setDraft(multi ? [...draft, { id: classId, kind: 'CLASSIFICATION', classId }] : [{ id: classId, kind: 'CLASSIFICATION', classId }]);
  };
  return (
    <div className="flex flex-wrap gap-2" role={multi ? 'group' : 'radiogroup'} aria-label="Labels">
      {task.classes.map((c, i) => {
        const on = chosen.has(c.id);
        return (
          <button
            key={c.id}
            onClick={() => toggle(c.id)}
            disabled={readOnly}
            role={multi ? 'checkbox' : 'radio'}
            aria-checked={on}
            className={cn('flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm transition disabled:cursor-default', on ? 'text-ink' : 'border-line text-muted hover:border-line-strong')}
            style={on ? { borderColor: c.color, background: `${c.color}22`, boxShadow: `0 0 12px ${c.color}66` } : undefined}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />
            {c.name}
            {i < 9 && <kbd className="text-[10px] text-faint">{i + 1}</kbd>}
          </button>
        );
      })}
    </div>
  );
};

const Workspace = ({ task, mode }: { task: TaskDetailDto; mode: 'annotate' | 'review' }) => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const org = useAuth((s) => s.orgId);
  const me = useAuth((s) => s.user?.id);
  const canReview = useCan('review:decide');
  const item: DatasetItemDto = task.itemDetail;
  const kind = annotationKindForTaskType(task.dataset.taskType);
  const lock = useTaskLock(task, mode === 'annotate' && task.canEdit);
  const readOnly = mode === 'review' || !task.canEdit || lock.state !== 'held';
  const initial = useMemo(() => (item.annotations ?? []).map(fromDto), [item.annotations]);
  const [draft, setDraftState] = useState<DraftAnnotation[]>(initial);
  const [dirty, setDirty] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeClassId, setActiveClassId] = useState<string | null>(task.classes[0]?.id ?? null);
  const [rejecting, setRejecting] = useState(false);
  const [comment, setComment] = useState('');
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;

  useEffect(() => {
    setDraftState(initial);
    setDirty(false);
  }, [initial]);

  const setDraft = useCallback((d: DraftAnnotation[]) => {
    setDraftState(d);
    setDirty(true);
  }, []);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const refresh = () => void qc.invalidateQueries({ queryKey: [org] });
  const save = useMutation({
    mutationFn: () => api.put<DatasetItemDto>(`/tasks/${task.id}/annotations`, { annotations: draft.map(toInput) }),
    onSuccess: (saved) => {
      setDraftState((saved.annotations ?? []).map(fromDto));
      setDirty(false);
      toast.success('Annotations saved');
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const submit = useMutation({
    mutationFn: async () => {
      if (dirty) await api.put(`/tasks/${task.id}/annotations`, { annotations: draft.map(toInput) });
      return api.post<TaskDto>(`/tasks/${task.id}/submit`);
    },
    onSuccess: () => {
      setDirty(false);
      toast.success('Submitted for review');
      refresh();
      navigate(task.neighbors.nextId ? `/tasks/${task.neighbors.nextId}` : '/tasks');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const decide = useMutation({
    mutationFn: (decision: 'approve' | 'reject') => api.post<TaskDto>(`/reviews/${task.id}/${decision}`, decision === 'reject' ? { comment } : {}),
    onSuccess: async (_t, decision) => {
      toast.success(decision === 'approve' ? 'Approved' : 'Changes requested');
      setRejecting(false);
      setComment('');
      refresh();
      const next = await api.get<{ data: TaskDto[] }>('/reviews', { pageSize: 1, state: 'pending' }).catch(() => null);
      const nextId = next?.data.find((t) => t.id !== task.id)?.id;
      navigate(nextId ? `/reviews/${nextId}` : '/reviews');
    },
  });

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!readOnly && dirty) save.mutate();
        return;
      }
      const n = Number(e.key);
      if (n >= 1 && n <= 9 && task.classes[n - 1]) {
        const cls = task.classes[n - 1];
        if (!cls) return;
        if (kind === 'CLASSIFICATION' && !readOnly) {
          const multi = task.dataset.taskType === 'IMAGE_CLASSIFICATION';
          const has = draft.some((d) => d.classId === cls.id);
          setDraft(has ? draft.filter((d) => d.classId !== cls.id) : multi ? [...draft, { id: cls.id, kind: 'CLASSIFICATION', classId: cls.id }] : [{ id: cls.id, kind: 'CLASSIFICATION', classId: cls.id }]);
        } else setActiveClassId(cls.id);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [dirty, draft, kind, readOnly, save, setDraft, task.classes, task.dataset.taskType]);

  const cmap = new Map(task.classes.map((c) => [c.id, c]));
  const counts = draft.reduce<Record<string, number>>((acc, d) => ({ ...acc, [d.classId]: (acc[d.classId] ?? 0) + 1 }), {});
  const ownWork = task.assignee?.id === me;

  return (
    <div className="flex h-[calc(100vh-120px)] min-h-[560px] flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium">{item.fileName}</p>
          <p className="truncate text-xs text-faint">
            <Link to={`/datasets/${task.dataset.id}`} className="hover:text-brand">{task.dataset.name}</Link> · {TASK_TYPE_LABELS[task.dataset.taskType]}
          </p>
        </div>
        <StatusBadge status={task.status} />
        <PriorityBadge priority={task.priority} />
        {lock.state === 'blocked' && (
          <span className="flex items-center gap-1.5 text-xs text-warning">
            <Lock className="h-3.5 w-3.5" /> {lock.message}
          </span>
        )}
        {mode === 'annotate' && !task.canEdit && <span className="text-xs text-faint">Read-only</span>}
        {dirty && <span className="text-xs text-warning">Unsaved changes</span>}
        <div className="ml-auto flex items-center gap-2">
          {mode === 'annotate' && (
            <>
              <Button variant="ghost" size="icon" disabled={!task.neighbors.prevId} onClick={() => navigate(`/tasks/${task.neighbors.prevId}`)} aria-label="Previous task">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" disabled={!task.neighbors.nextId} onClick={() => navigate(`/tasks/${task.neighbors.nextId}`)} aria-label="Next task">
                <ChevronRight className="h-4 w-4" />
              </Button>
              {!readOnly && (
                <>
                  <Button variant="secondary" icon={<Save className="h-4 w-4" />} disabled={!dirty} loading={save.isPending} onClick={() => save.mutate()}>Save</Button>
                  <Button icon={<Send className="h-4 w-4" />} disabled={draft.length === 0} loading={submit.isPending} onClick={() => submit.mutate()}>Submit</Button>
                </>
              )}
              {task.status === 'SUBMITTED' && canReview && !ownWork && (
                <Button variant="secondary" onClick={() => navigate(`/reviews/${task.id}`)}>Review</Button>
              )}
            </>
          )}
          {mode === 'review' && task.status === 'SUBMITTED' && canReview && (
            <>
              <Button variant="danger" icon={<X className="h-4 w-4" />} onClick={() => setRejecting(true)} disabled={ownWork && !decide.isIdle}>Reject</Button>
              <Button variant="success" icon={<Check className="h-4 w-4" />} loading={decide.isPending && decide.variables === 'approve'} onClick={() => decide.mutate('approve')}>Approve</Button>
            </>
          )}
        </div>
      </div>
      {mode === 'review' && <InlineError error={decide.error} />}

      <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-h-0">
          {kind === 'BBOX' && (
            <ImageAnnotator
              itemId={item.id}
              width={item.width ?? 1}
              height={item.height ?? 1}
              classes={task.classes}
              annotations={draft}
              onChange={setDraft}
              activeClassId={activeClassId}
              selectedId={selectedId}
              onSelect={setSelectedId}
              readOnly={readOnly}
            />
          )}
          {kind === 'SPAN' && (
            <TextAnnotator text={item.text ?? ''} classes={task.classes} annotations={draft} onChange={setDraft} activeClassId={activeClassId} selectedId={selectedId} onSelect={setSelectedId} readOnly={readOnly} />
          )}
          {kind === 'CLASSIFICATION' && (
            <div className="flex h-full flex-col gap-4">
              <div className="min-h-0 flex-1 overflow-auto rounded-xl2 bg-black/20 p-4 shadow-glow ring-1 ring-brand/40">
                {item.text !== null ? (
                  <p className="whitespace-pre-wrap text-[17px] leading-8">{item.text}</p>
                ) : (
                  <AuthImage itemId={item.id} className="mx-auto max-h-full rounded-md object-contain" />
                )}
              </div>
              <Panel title={task.dataset.taskType === 'IMAGE_CLASSIFICATION' ? 'Labels (multiple allowed)' : 'Label'}>
                <ClassificationPicker task={task} draft={draft} setDraft={setDraft} readOnly={readOnly} />
              </Panel>
            </div>
          )}
        </div>

        <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto">
          {kind !== 'CLASSIFICATION' && (
            <Panel title="Labels" bodyClassName="pt-2">
              <ul className="space-y-1">
                {task.classes.map((c, i) => (
                  <li key={c.id}>
                    <button
                      onClick={() => setActiveClassId(c.id)}
                      className={cn('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition', activeClassId === c.id ? 'bg-white/[0.07] text-ink' : 'text-muted hover:bg-white/[0.04]')}
                      aria-pressed={activeClassId === c.id}
                    >
                      <span className="h-3 w-3 rounded-sm" style={{ background: c.color, boxShadow: activeClassId === c.id ? `0 0 10px ${c.color}` : undefined }} />
                      <span className="flex-1 truncate">{c.name}</span>
                      <span className="text-xs tabular-nums text-faint">{counts[c.id] ?? 0}</span>
                      {i < 9 && <kbd className="rounded bg-white/5 px-1.5 text-[10px] text-faint">{i + 1}</kbd>}
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {kind !== 'CLASSIFICATION' && (
            <Panel title={`Annotations (${draft.length})`} bodyClassName="pt-2">
              {draft.length === 0 ? (
                <p className="text-sm text-muted">{readOnly ? 'No annotations.' : kind === 'BBOX' ? 'Drag on the image to draw a box.' : 'Select text to label it.'}</p>
              ) : (
                <ul className="space-y-1.5">
                  {draft.map((d) => {
                    const c = cmap.get(d.classId);
                    return (
                      <li
                        key={d.id}
                        onClick={() => setSelectedId(d.id)}
                        className={cn('flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5', selectedId === d.id ? 'border-brand/50 bg-brand/5' : 'border-transparent hover:bg-white/[0.03]')}
                      >
                        <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: c?.color }} />
                        {readOnly ? (
                          <span className="flex-1 truncate text-sm">{c?.name}</span>
                        ) : (
                          <Select
                            className="h-7 flex-1 px-2 text-xs"
                            value={d.classId}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => setDraft(draft.map((x) => (x.id === d.id ? { ...x, classId: e.target.value } : x)))}
                            aria-label="Annotation class"
                          >
                            {task.classes.map((k) => (
                              <option key={k.id} value={k.id}>{k.name}</option>
                            ))}
                          </Select>
                        )}
                        <span className="max-w-[90px] truncate text-[11px] text-faint">
                          {d.span ? `“${d.span.text}”` : d.bbox ? `${Math.round(d.bbox.width * (item.width ?? 0))}×${Math.round(d.bbox.height * (item.height ?? 0))}` : ''}
                        </span>
                        {!readOnly && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setDraft(draft.filter((x) => x.id !== d.id));
                            }}
                            className="text-faint hover:text-danger"
                            aria-label="Delete annotation"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>
          )}
          <Panel title="Details" bodyClassName="pt-2 text-sm">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-muted">
              <dt>Assignee</dt>
              <dd className="text-ink">{task.assignee?.name ?? 'Unassigned'}</dd>
              <dt>Due</dt>
              <dd>{fmtDate(task.dueDate)}</dd>
              <dt>Submitted</dt>
              <dd>{fmtDateTime(task.submittedAt)}</dd>
              {item.width && (
                <>
                  <dt>Size</dt>
                  <dd>{item.width}×{item.height}px</dd>
                </>
              )}
            </dl>
            {!readOnly && <p className="mt-3 text-[11px] leading-relaxed text-faint">Shortcuts: 1–9 label · B draw · V select · Del remove · +/− zoom · Ctrl+S save</p>}
          </Panel>
          {task.history.length > 0 && (
            <Panel title="Review history" bodyClassName="pt-2">
              <ul className="space-y-3">
                {task.history.map((r) => (
                  <li key={r.id} className="text-sm">
                    <div className="flex items-center justify-between">
                      <StatusBadge status={r.decision} />
                      <span className="text-[11px] text-faint">{fmtDateTime(r.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted">{r.reviewer.name}</p>
                    {r.comment && <p className="mt-1 rounded-md bg-white/[0.03] px-2 py-1.5 text-sm">{r.comment}</p>}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </aside>
      </div>
      <Modal
        open={rejecting}
        onClose={() => setRejecting(false)}
        title="Request changes"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRejecting(false)}>Cancel</Button>
            <Button variant="danger" disabled={comment.trim().length < 3} loading={decide.isPending} onClick={() => decide.mutate('reject')}>Reject</Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-muted">Explain what the annotator should fix. They will see this comment on the task.</p>
        <Textarea value={comment} onChange={(e) => setComment(e.target.value)} autoFocus aria-label="Rejection comment" />
        <div className="mt-3"><InlineError error={decide.error} /></div>
      </Modal>
    </div>
  );
};

export const AnnotatePage = ({ mode }: { mode: 'annotate' | 'review' }) => {
  const { id = '' } = useParams();
  const task = useTask(id);
  if (task.isLoading) return <LoadingState />;
  if (task.error || !task.data) return <ErrorState error={task.error ?? new HttpError(404, 'NOT_FOUND', 'Task not found')} />;
  return <Workspace key={`${task.data.id}-${mode}`} task={task.data} mode={mode} />;
};
