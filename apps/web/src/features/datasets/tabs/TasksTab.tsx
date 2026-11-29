import { can, PRIORITIES, type DatasetDto, type Priority } from '@labelflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Field, InlineError, Input, Panel, Select, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { titleCase } from '@/lib/format';
import { useMembers, useTasks } from '@/lib/queries';

export const TasksTab = ({ dataset }: { dataset: DatasetDto }) => {
  const members = useMembers();
  const tasks = useTasks({ datasetId: dataset.id, pageSize: 1 });
  const [assigneeId, setAssigneeId] = useState('');
  const [priority, setPriority] = useState<Priority>('MEDIUM');
  const [dueDate, setDueDate] = useState('');
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: () =>
      api.post<{ created: number }>('/tasks', {
        datasetId: dataset.id,
        priority,
        assigneeId: assigneeId || undefined,
        dueDate: dueDate ? new Date(`${dueDate}T23:59:00`).toISOString() : undefined,
      }),
    onSuccess: (r) => {
      void qc.invalidateQueries();
      toast.success(r.created ? `Created ${r.created} task(s)` : 'Every item already has a task');
    },
  });
  const annotators = (members.data ?? []).filter((m) => can(m.role, 'task:annotate'));
  const total = tasks.data?.meta.total ?? 0;
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
      <Panel title="Create annotation tasks" subtitle="One task is created for every item that doesn't have one yet.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Assignee" htmlFor="t-assignee" hint="Leave unassigned so annotators can claim tasks">
            <Select id="t-assignee" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
              <option value="">Unassigned</option>
              {annotators.map((m) => (
                <option key={m.userId} value={m.userId}>{m.name} · {titleCase(m.role)}</option>
              ))}
            </Select>
          </Field>
          <Field label="Priority" htmlFor="t-priority">
            <Select id="t-priority" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>{titleCase(p)}</option>
              ))}
            </Select>
          </Field>
          <Field label="Deadline" htmlFor="t-due">
            <Input id="t-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
        </div>
        <div className="mt-4">
          <InlineError error={create.error} />
        </div>
        <Button className="mt-4" loading={create.isPending} onClick={() => create.mutate()}>Create tasks</Button>
      </Panel>
      <Panel title="Task coverage">
        <p className="text-3xl font-semibold tabular-nums">
          {total}
          <span className="ml-2 text-base font-normal text-muted">/ {dataset.itemCount} items have a task</span>
        </p>
        <Link to={`/tasks?datasetId=${dataset.id}`} className="mt-4 inline-block text-sm text-brand hover:underline">Manage tasks for this dataset →</Link>
      </Panel>
    </div>
  );
};
