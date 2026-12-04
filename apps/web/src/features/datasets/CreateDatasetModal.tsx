import { COCO_OBJECT_LABELS, DATA_TYPES, LABEL_COLORS, TASK_TYPE_LABELS, TASK_TYPES_BY_DATA_TYPE, type DataType, type DatasetDto, type TaskType } from '@labelflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Field, InlineError, Input, Modal, Select, Textarea, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useProjects } from '@/lib/queries';

const COLORS = LABEL_COLORS;
const PRESETS: Record<TaskType, string[]> = {
  OBJECT_DETECTION: ['car', 'pedestrian', 'traffic sign'],
  IMAGE_CLASSIFICATION: ['cat', 'dog'],
  NER: ['ORGANIZATION', 'PERSON', 'LOCATION', 'TECHNOLOGY'],
  TEXT_CLASSIFICATION: ['billing', 'technical', 'account'],
  SENTIMENT: ['POSITIVE', 'NEUTRAL', 'NEGATIVE'],
};

export const CreateDatasetModal = ({ open, onClose, defaultProjectId }: { open: boolean; onClose: () => void; defaultProjectId?: string }) => {
  const projects = useProjects();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [projectId, setProjectId] = useState(defaultProjectId ?? '');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [dataType, setDataType] = useState<DataType>('IMAGE');
  const [taskType, setTaskType] = useState<TaskType>('OBJECT_DETECTION');
  const [classes, setClasses] = useState(PRESETS.OBJECT_DETECTION.map((n, i) => ({ name: n, color: COLORS[i % COLORS.length] as string })));
  const [newClass, setNewClass] = useState('');

  useEffect(() => {
    if (!projectId && projects.data?.[0]) setProjectId(defaultProjectId ?? projects.data[0].id);
  }, [projects.data, projectId, defaultProjectId]);

  const pickTaskType = (t: TaskType) => {
    setTaskType(t);
    setClasses(PRESETS[t].map((n, i) => ({ name: n, color: COLORS[i % COLORS.length] as string })));
  };
  const create = useMutation({
    mutationFn: () => api.post<DatasetDto>('/datasets', { projectId, name, description, dataType, taskType, classes }),
    onSuccess: (d) => {
      void qc.invalidateQueries();
      toast.success('Dataset created');
      onClose();
      navigate(`/datasets/${d.id}?tab=upload`);
    },
  });
  const addClass = () => {
    const n = newClass.trim();
    if (!n || classes.some((c) => c.name.toLowerCase() === n.toLowerCase())) return;
    setClasses([...classes, { name: n, color: COLORS[classes.length % COLORS.length] as string }]);
    setNewClass('');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title="New dataset"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button loading={create.isPending} disabled={!projectId || name.trim().length < 2} onClick={() => create.mutate()}>Create dataset</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Project" htmlFor="ds-project">
          <Select id="ds-project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Name" htmlFor="ds-name">
          <Input id="ds-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Street scenes v2" />
        </Field>
        <Field label="Data type" htmlFor="ds-type">
          <Select
            id="ds-type"
            value={dataType}
            onChange={(e) => {
              const d = e.target.value as DataType;
              setDataType(d);
              pickTaskType(TASK_TYPES_BY_DATA_TYPE[d][0] as TaskType);
            }}
          >
            {DATA_TYPES.map((d) => (
              <option key={d} value={d}>{d === 'IMAGE' ? 'Images (JPG, PNG, WEBP)' : 'Text (TXT, CSV, JSON, JSONL)'}</option>
            ))}
          </Select>
        </Field>
        <Field label="Annotation task" htmlFor="ds-task">
          <Select id="ds-task" value={taskType} onChange={(e) => pickTaskType(e.target.value as TaskType)}>
            {TASK_TYPES_BY_DATA_TYPE[dataType].map((t) => (
              <option key={t} value={t}>{TASK_TYPE_LABELS[t]}</option>
            ))}
          </Select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Description" htmlFor="ds-desc">
            <Textarea id="ds-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <span className="label">Classes</span>
          {taskType === 'OBJECT_DETECTION' && (
            <Button
              className="mb-2 mt-2"
              variant="secondary"
              onClick={() => setClasses(COCO_OBJECT_LABELS.map((label, i) => ({ name: label, color: COLORS[i % COLORS.length] as string })))}
            >Use all 80 COCO categories</Button>
          )}
          <div className="flex flex-wrap gap-2">
            {classes.map((c, i) => (
              <span key={c.name} className="flex items-center gap-1.5 rounded-md border border-line bg-surface px-2 py-1 text-xs">
                <input
                  type="color"
                  value={c.color}
                  aria-label={`Color for ${c.name}`}
                  onChange={(e) => setClasses(classes.map((k, j) => (j === i ? { ...k, color: e.target.value.toUpperCase() } : k)))}
                  className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                {c.name}
                <button onClick={() => setClasses(classes.filter((_, j) => j !== i))} aria-label={`Remove ${c.name}`} className="text-faint hover:text-danger">
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <Input value={newClass} placeholder="Add a class" onChange={(e) => setNewClass(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addClass())} />
            <Button variant="secondary" onClick={addClass} icon={<Plus className="h-4 w-4" />}>Add</Button>
          </div>
        </div>
      </div>
      <div className="mt-4">
        <InlineError error={create.error} />
      </div>
    </Modal>
  );
};
