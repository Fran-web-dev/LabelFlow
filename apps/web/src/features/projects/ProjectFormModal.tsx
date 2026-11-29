import { zodResolver } from '@hookform/resolvers/zod';
import { createProjectSchema, type ProjectDto } from '@labelflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Button, Field, InlineError, Input, Modal, Textarea, toast } from '@/components/ui';
import { api } from '@/lib/api';

type Values = z.input<typeof createProjectSchema>;

export const ProjectFormModal = ({ open, onClose, project, onSaved }: { open: boolean; onClose: () => void; project?: ProjectDto; onSaved?: (p: ProjectDto) => void }) => {
  const qc = useQueryClient();
  const form = useForm<Values>({ resolver: zodResolver(createProjectSchema), values: { name: project?.name ?? '', description: project?.description ?? '' } });
  const save = useMutation({
    mutationFn: (v: Values) => (project ? api.patch<ProjectDto>(`/projects/${project.id}`, v) : api.post<ProjectDto>('/projects', v)),
    onSuccess: (p) => {
      void qc.invalidateQueries();
      toast.success(project ? 'Project updated' : 'Project created');
      onSaved?.(p);
      onClose();
      form.reset();
    },
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={project ? 'Edit project' : 'New project'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>{project ? 'Save' : 'Create project'}</Button>
        </>
      }
    >
      <form className="space-y-4" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
        <Field label="Name" htmlFor="p-name" error={form.formState.errors.name?.message}>
          <Input id="p-name" {...form.register('name')} autoFocus />
        </Field>
        <Field label="Description" htmlFor="p-desc" error={form.formState.errors.description?.message}>
          <Textarea id="p-desc" {...form.register('description')} />
        </Field>
        <InlineError error={save.error} />
      </form>
    </Modal>
  );
};
