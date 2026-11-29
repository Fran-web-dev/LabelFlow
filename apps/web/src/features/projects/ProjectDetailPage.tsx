import { useMutation } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Can } from '@/components/Guard';
import { Button, ErrorState, LoadingState, Modal, PageHeader, StatCard, toast } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { fmtNumber } from '@/lib/format';
import { useProject } from '@/lib/queries';
import { CreateDatasetModal } from '../datasets/CreateDatasetModal';
import { DatasetTable } from '../datasets/DatasetsPage';
import { ProjectFormModal } from './ProjectFormModal';

export const ProjectDetailPage = () => {
  const { id = '' } = useParams();
  const project = useProject(id);
  const [edit, setEdit] = useState(false);
  const [del, setDel] = useState(false);
  const [newDs, setNewDs] = useState(false);
  const navigate = useNavigate();
  const remove = useMutation({
    mutationFn: () => api.delete(`/projects/${id}`),
    onSuccess: () => {
      toast.success('Project deleted');
      navigate('/projects');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (project.isLoading) return <LoadingState />;
  if (project.error || !project.data) return <ErrorState error={project.error} />;
  const p = project.data;
  return (
    <div>
      <PageHeader
        title={p.name}
        description={p.description || undefined}
        actions={
          <>
            <Can permission="project:update">
              <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setEdit(true)}>Edit</Button>
            </Can>
            <Can permission="project:delete">
              <Button variant="secondary" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDel(true)}>Delete</Button>
            </Can>
            <Can permission="dataset:create">
              <Button icon={<Plus className="h-4 w-4" />} onClick={() => setNewDs(true)}>New dataset</Button>
            </Can>
          </>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label="Datasets" value={p.datasetCount} />
        <StatCard label="Items" value={fmtNumber(p.itemCount)} />
        <StatCard label="Approved items" value={fmtNumber(p.completedItems)} tone="success" />
        <StatCard label="Completion" value={`${p.itemCount ? Math.round((p.completedItems / p.itemCount) * 100) : 0}%`} />
      </div>
      <DatasetTable projectId={p.id} />
      <ProjectFormModal open={edit} onClose={() => setEdit(false)} project={p} />
      <CreateDatasetModal open={newDs} onClose={() => setNewDs(false)} defaultProjectId={p.id} />
      <Modal
        open={del}
        onClose={() => setDel(false)}
        title="Delete project?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDel(false)}>Cancel</Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>Delete project</Button>
          </>
        }
      >
        <p className="text-sm text-muted">“{p.name}” and its {p.datasetCount} dataset(s) will be removed from the workspace. Exports already downloaded are not affected.</p>
      </Modal>
    </div>
  );
};
