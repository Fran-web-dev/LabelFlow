import type { ActivityDto } from '@labelflow/shared';

const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');

export const describeActivity = (a: ActivityDto): string => {
  const who = a.actor?.name ?? 'Someone';
  const m = a.meta;
  switch (a.action) {
    case 'organization.created':
      return `${who} created the organization ${str(m.name)}`;
    case 'project.created':
      return `${who} created project ${str(m.name)}`;
    case 'project.updated':
      return `${who} updated a project`;
    case 'project.deleted':
      return `${who} deleted a project`;
    case 'dataset.created':
      return `${who} created dataset ${str(m.name)}`;
    case 'dataset.uploaded':
      return `${who} uploaded ${str(m.items)} item(s)`;
    case 'dataset.versioned':
      return `${who} published version v${str(m.version)}`;
    case 'dataset.exported':
      return `${who} exported ${str(m.items)} item(s) as ${str(m.format)}`;
    case 'dataset.deleted':
      return `${who} deleted a dataset`;
    case 'tasks.created':
      return `${who} created ${str(m.count)} task(s)`;
    case 'task.assigned':
      return `${who} assigned a task`;
    case 'task.claimed':
      return `${who} claimed a task`;
    case 'task.submitted':
      return `${who} submitted a task for review`;
    case 'annotations.saved':
      return `${who} saved ${str(m.count)} annotation(s)`;
    case 'review.approved':
      return `${who} approved a task`;
    case 'review.rejected':
      return `${who} requested changes: “${str(m.comment)}”`;
    case 'member.joined':
      return `${who} joined as ${str(m.role).toLowerCase().replace('_', ' ')}`;
    case 'member.role_changed':
      return `${who} changed a role to ${str(m.to).toLowerCase().replace('_', ' ')}`;
    case 'member.removed':
      return `${who} removed a member`;
    case 'invitation.created':
      return `${who} invited ${str(m.email)}`;
    default:
      return `${who} · ${a.action}`;
  }
};
