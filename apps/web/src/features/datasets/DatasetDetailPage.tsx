import { ITEM_STATUSES, TASK_TYPE_LABELS, type DatasetDto } from '@labelflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Can, useCan } from '@/components/Guard';
import { Button, ErrorState, Field, InlineError, Input, LoadingState, Modal, PageHeader, StatCard, Tabs, Textarea, toast } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { fmtNumber } from '@/lib/format';
import { useDataset } from '@/lib/queries';
import { ClassesTab } from './tabs/ClassesTab';
import { ExportTab } from './tabs/ExportTab';
import { ItemsTab } from './tabs/ItemsTab';
import { StatsTab } from './tabs/StatsTab';
import { TasksTab } from './tabs/TasksTab';
import { UploadTab } from './tabs/UploadTab';
import { VersionsTab } from './tabs/VersionsTab';

type Tab = 'items' | 'upload' | 'classes' | 'tasks' | 'versions' | 'export' | 'stats';

const EditModal = ({ dataset, open, onClose }: { dataset: DatasetDto; open: boolean; onClose: () => void }) => {
  const [name, setName] = useState(dataset.name);
  const [description, setDescription] = useState(dataset.description);
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: () => api.patch(`/datasets/${dataset.id}`, { name, description }),
    onSuccess: () => {
      void qc.invalidateQueries();
      toast.success('Dataset updated');
      onClose();
    },
  });
  return (
    <Modal open={open} onClose={onClose} title="Edit dataset" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={save.isPending} onClick={() => save.mutate()}>Save</Button></>}>
      <div className="space-y-4">
        <Field label="Name" htmlFor="ed-name">
          <Input id="ed-name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Description" htmlFor="ed-desc">
          <Textarea id="ed-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <InlineError error={save.error} />
      </div>
    </Modal>
  );
};

export const DatasetDetailPage = () => {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab | null) ?? 'items';
  const ds = useDataset(id);
  const [edit, setEdit] = useState(false);
  const [del, setDel] = useState(false);
  const navigate = useNavigate();
  const canUpload = useCan('dataset:upload');
  const canTasks = useCan('task:create');
  const canExport = useCan('dataset:export');
  const remove = useMutation({
    mutationFn: () => api.delete(`/datasets/${id}`),
    onSuccess: () => {
      toast.success('Dataset deleted');
      navigate('/datasets');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (ds.isLoading) return <LoadingState />;
  if (ds.error || !ds.data) return <ErrorState error={ds.error} />;
  const d = ds.data;
  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'items', label: 'Items', count: d.itemCount },
    ...(canUpload ? [{ id: 'upload' as const, label: 'Upload' }] : []),
    { id: 'classes', label: 'Classes', count: d.classes.length },
    ...(canTasks ? [{ id: 'tasks' as const, label: 'Tasks' }] : []),
    { id: 'versions', label: 'Versions', count: d.version },
    ...(canExport ? [{ id: 'export' as const, label: 'Export' }] : []),
    { id: 'stats', label: 'Statistics' },
  ];
  return (
    <div>
      <PageHeader
        title={d.name}
        description={`${TASK_TYPE_LABELS[d.taskType]} · ${d.projectName}${d.description ? ` · ${d.description}` : ''}`}
        actions={
          <>
            <Can permission="dataset:update">
              <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setEdit(true)}>Edit</Button>
            </Can>
            <Can permission="dataset:delete">
              <Button variant="secondary" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDel(true)}>Delete</Button>
            </Can>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label="Items" value={fmtNumber(d.itemCount)} />
        <StatCard label="Annotated" value={fmtNumber(d.annotatedCount)} tone="secondary" />
        <StatCard label="Approved" value={fmtNumber(d.approvedCount)} tone="success" />
        <StatCard label="Current version" value={d.version ? `v${d.version}` : 'Draft'} />
      </div>
      <Tabs tabs={tabs} value={tab} onChange={(t) => setParams({ tab: t }, { replace: true })} />
      {tab === 'items' && <ItemsTab dataset={d} statuses={ITEM_STATUSES} />}
      {tab === 'upload' && <UploadTab dataset={d} />}
      {tab === 'classes' && <ClassesTab dataset={d} />}
      {tab === 'tasks' && <TasksTab dataset={d} />}
      {tab === 'versions' && <VersionsTab dataset={d} />}
      {tab === 'export' && <ExportTab dataset={d} />}
      {tab === 'stats' && <StatsTab dataset={d} />}
      <EditModal key={d.updatedAt} dataset={d} open={edit} onClose={() => setEdit(false)} />
      <Modal
        open={del}
        onClose={() => setDel(false)}
        title="Delete dataset?"
        footer={<><Button variant="ghost" onClick={() => setDel(false)}>Cancel</Button><Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>Delete dataset</Button></>}
      >
        <p className="text-sm text-muted">“{d.name}” and its {d.itemCount} items will be removed from the workspace.</p>
      </Modal>
    </div>
  );
};
