import { COCO_OBJECT_LABELS, LABEL_COLORS, type AnnotationClassDto, type DatasetDto } from '@labelflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useCan } from '@/components/Guard';
import { Button, Input, Panel, Table, Td, toast } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';

const Row = ({ cls, editable }: { cls: AnnotationClassDto; editable: boolean }) => {
  const [name, setName] = useState(cls.name);
  const qc = useQueryClient();
  const done = () => void qc.invalidateQueries();
  const update = useMutation({ mutationFn: (body: { name?: string; color?: string }) => api.patch(`/classes/${cls.id}`, body), onSuccess: done, onError: (e) => toast.error(errorMessage(e)) });
  const remove = useMutation({ mutationFn: () => api.delete(`/classes/${cls.id}`), onSuccess: () => (done(), toast.success('Class removed')), onError: (e) => toast.error(errorMessage(e)) });
  return (
    <tr>
      <Td className="w-12">
        <input type="color" disabled={!editable} value={cls.color} aria-label={`Color of ${cls.name}`} onChange={(e) => update.mutate({ color: e.target.value.toUpperCase() })} className="h-6 w-6 cursor-pointer rounded bg-transparent" />
      </Td>
      <Td>
        {editable ? (
          <Input className="h-8 max-w-xs" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== cls.name && update.mutate({ name: name.trim() })} aria-label="Class name" />
        ) : (
          cls.name
        )}
      </Td>
      <Td className="tabular-nums text-muted">{cls.annotationCount ?? 0}</Td>
      <Td className="w-12 text-right">
        {editable && (
          <button onClick={() => remove.mutate()} disabled={(cls.annotationCount ?? 0) > 0} title={(cls.annotationCount ?? 0) > 0 ? 'Class is in use' : 'Delete'} className="text-faint hover:text-danger disabled:opacity-30" aria-label={`Delete ${cls.name}`}>
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </Td>
    </tr>
  );
};

export const ClassesTab = ({ dataset }: { dataset: DatasetDto }) => {
  const editable = useCan('dataset:update');
  const [name, setName] = useState('');
  const [color, setColor] = useState('#38BDF8');
  const qc = useQueryClient();
  const add = useMutation({
    mutationFn: () => api.post(`/datasets/${dataset.id}/classes`, { name: name.trim(), color }),
    onSuccess: () => {
      setName('');
      void qc.invalidateQueries();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const addCoco = useMutation({
    mutationFn: () => api.post<{ added: number; restored: number; alreadyPresent: number }>(`/datasets/${dataset.id}/classes/bulk`, {
      classes: COCO_OBJECT_LABELS.map((label, index) => ({ name: label, color: LABEL_COLORS[index % LABEL_COLORS.length] })),
    }),
    onSuccess: (result) => {
      void qc.invalidateQueries();
      toast.success(`${result.added + result.restored} COCO labels added${result.alreadyPresent ? ` · ${result.alreadyPresent} already existed` : ''}`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Panel>
      {editable && dataset.taskType === 'OBJECT_DETECTION' && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">Add a standard set of 80 object labels, then customize it for this dataset.</p>
          <Button variant="secondary" loading={addCoco.isPending} onClick={() => addCoco.mutate()}>Add COCO-80 categories</Button>
        </div>
      )}
      <Table head={['Color', 'Name', 'Annotations', '']}>
        {dataset.classes.map((c) => (
          <Row key={c.id} cls={c} editable={editable} />
        ))}
      </Table>
      {editable && (
        <div className="mt-4 flex max-w-md gap-2">
          <input type="color" value={color} onChange={(e) => setColor(e.target.value.toUpperCase())} className="h-10 w-10 cursor-pointer rounded bg-transparent" aria-label="New class color" />
          <Input value={name} placeholder="New class name" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && name.trim() && add.mutate()} />
          <Button icon={<Plus className="h-4 w-4" />} disabled={!name.trim()} loading={add.isPending} onClick={() => add.mutate()}>Add</Button>
        </div>
      )}
    </Panel>
  );
};
