type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';
interface Op {
  tag: string;
  summary: string;
  auth?: 'none' | 'user' | 'org';
  body?: string;
  query?: string[];
  multipart?: boolean;
  roles?: string;
}

const routes: Record<string, Partial<Record<Method, Op>>> = {
  '/auth/register': { post: { tag: 'Auth', summary: 'Create an account (and an organization, or accept an invite)', auth: 'none', body: 'RegisterInput' } },
  '/auth/login': { post: { tag: 'Auth', summary: 'Sign in; sets the httpOnly refresh cookie', auth: 'none', body: 'LoginInput' } },
  '/auth/refresh': { post: { tag: 'Auth', summary: 'Rotate the refresh token (cookie) and get a new access token', auth: 'none' } },
  '/auth/logout': { post: { tag: 'Auth', summary: 'Revoke the refresh token family', auth: 'none' } },
  '/auth/me': {
    get: { tag: 'Auth', summary: 'Current user and memberships', auth: 'user' },
    patch: { tag: 'Auth', summary: 'Update profile', auth: 'user', body: '{ name }' },
  },
  '/auth/password': { post: { tag: 'Auth', summary: 'Change password (revokes all sessions)', auth: 'user', body: '{ currentPassword, newPassword }' } },
  '/organizations': {
    get: { tag: 'Organizations', summary: 'Organizations of the current user', auth: 'user' },
    post: { tag: 'Organizations', summary: 'Create an organization (caller becomes ADMIN)', auth: 'user', body: '{ name }' },
  },
  '/organizations/{id}': {
    get: { tag: 'Organizations', summary: 'Organization details', auth: 'user' },
    patch: { tag: 'Organizations', summary: 'Rename organization', auth: 'user', roles: 'ADMIN', body: '{ name }' },
  },
  '/organizations/{id}/members': { get: { tag: 'Organizations', summary: 'List members', auth: 'user' } },
  '/organizations/{id}/members/{memberId}': {
    patch: { tag: 'Organizations', summary: 'Change a member role', auth: 'user', roles: 'ADMIN', body: '{ role }' },
    delete: { tag: 'Organizations', summary: 'Remove a member', auth: 'user', roles: 'ADMIN' },
  },
  '/organizations/{id}/invitations': {
    get: { tag: 'Organizations', summary: 'Pending invitations', auth: 'user', roles: 'ADMIN' },
    post: { tag: 'Organizations', summary: 'Invite by email; returns a one-time invite URL', auth: 'user', roles: 'ADMIN', body: '{ email, role }' },
  },
  '/organizations/{id}/invitations/{invitationId}': { delete: { tag: 'Organizations', summary: 'Revoke an invitation', auth: 'user', roles: 'ADMIN' } },
  '/invitations/{token}': { get: { tag: 'Organizations', summary: 'Preview an invitation', auth: 'none' } },
  '/invitations/{token}/accept': { post: { tag: 'Organizations', summary: 'Accept an invitation as the signed-in user', auth: 'user' } },
  '/projects': {
    get: { tag: 'Projects', summary: 'List projects', query: ['q'] },
    post: { tag: 'Projects', summary: 'Create project', roles: 'ADMIN, PROJECT_MANAGER', body: '{ name, description }' },
  },
  '/projects/{id}': {
    get: { tag: 'Projects', summary: 'Get project' },
    patch: { tag: 'Projects', summary: 'Update project', roles: 'ADMIN, PROJECT_MANAGER' },
    delete: { tag: 'Projects', summary: 'Soft-delete project and its datasets', roles: 'ADMIN' },
  },
  '/datasets': {
    get: { tag: 'Datasets', summary: 'List datasets', query: ['page', 'pageSize', 'q', 'projectId', 'dataType', 'sort', 'order'] },
    post: { tag: 'Datasets', summary: 'Create dataset with classes', roles: 'ADMIN, PROJECT_MANAGER', body: 'CreateDatasetInput' },
  },
  '/datasets/{id}': {
    get: { tag: 'Datasets', summary: 'Dataset details and statistics' },
    patch: { tag: 'Datasets', summary: 'Rename / move dataset', roles: 'ADMIN, PROJECT_MANAGER' },
    delete: { tag: 'Datasets', summary: 'Soft-delete dataset', roles: 'ADMIN' },
  },
  '/datasets/{id}/upload': {
    post: { tag: 'Datasets', summary: 'Upload files (field "files"). Images: JPG/PNG/WEBP. Text: TXT/CSV/JSON/JSONL', multipart: true, roles: 'ADMIN, PROJECT_MANAGER' },
  },
  '/datasets/{id}/items': { get: { tag: 'Datasets', summary: 'List items with annotations', query: ['page', 'pageSize', 'status', 'q', 'order'] } },
  '/datasets/{id}/classes': { post: { tag: 'Datasets', summary: 'Add a class', body: '{ name, color }', roles: 'ADMIN, PROJECT_MANAGER' } },
  '/datasets/{id}/versions': {
    get: { tag: 'Datasets', summary: 'List versions' },
    post: { tag: 'Datasets', summary: 'Freeze a new version snapshot', body: '{ note }', roles: 'ADMIN, PROJECT_MANAGER' },
  },
  '/datasets/{id}/export': { post: { tag: 'Exports', summary: 'Generate an export', body: 'ExportInput', roles: 'ADMIN, PROJECT_MANAGER, REVIEWER' } },
  '/datasets/{id}/exports': { get: { tag: 'Exports', summary: 'Export history' } },
  '/exports/{id}': { get: { tag: 'Exports', summary: 'Export metadata' } },
  '/exports/{id}/download': { get: { tag: 'Exports', summary: 'Download export file', roles: 'ADMIN, PROJECT_MANAGER, REVIEWER' } },
  '/classes/{id}': {
    patch: { tag: 'Datasets', summary: 'Rename / recolor class', roles: 'ADMIN, PROJECT_MANAGER' },
    delete: { tag: 'Datasets', summary: 'Delete an unused class', roles: 'ADMIN, PROJECT_MANAGER' },
  },
  '/items/{id}': {
    get: { tag: 'Datasets', summary: 'Item with annotations' },
    delete: { tag: 'Datasets', summary: 'Soft-delete item', roles: 'ADMIN, PROJECT_MANAGER' },
  },
  '/items/{id}/file': { get: { tag: 'Datasets', summary: 'Stream the item file (authenticated)' } },
  '/annotations': {
    get: { tag: 'Annotations', summary: 'List annotations', query: ['itemId', 'datasetId', 'page', 'pageSize'] },
    post: { tag: 'Annotations', summary: 'Create one annotation (acquires the task lock)', body: 'AnnotationInput & { itemId }' },
  },
  '/annotations/{id}': {
    patch: { tag: 'Annotations', summary: 'Update an annotation', body: '{ classId?, bbox?, span? }' },
    delete: { tag: 'Annotations', summary: 'Delete an annotation' },
  },
  '/tasks': {
    get: { tag: 'Tasks', summary: 'List tasks visible to the caller', query: ['page', 'pageSize', 'status', 'datasetId', 'mine', 'priority', 'q', 'sort', 'order'] },
    post: { tag: 'Tasks', summary: 'Create tasks for dataset items without one', roles: 'ADMIN, PROJECT_MANAGER', body: '{ datasetId, itemIds?, priority, dueDate?, assigneeId? }' },
  },
  '/tasks/{id}': {
    get: { tag: 'Tasks', summary: 'Task with item, classes and review history' },
    patch: { tag: 'Tasks', summary: 'Change priority / deadline', roles: 'ADMIN, PROJECT_MANAGER' },
  },
  '/tasks/{id}/assign': { post: { tag: 'Tasks', summary: 'Assign or reassign', roles: 'ADMIN, PROJECT_MANAGER', body: '{ assigneeId | null }' } },
  '/tasks/{id}/claim': { post: { tag: 'Tasks', summary: 'Claim an unassigned task' } },
  '/tasks/{id}/lock': {
    post: { tag: 'Tasks', summary: 'Acquire / renew the edit lock (409 if held by someone else)' },
    delete: { tag: 'Tasks', summary: 'Release the edit lock' },
  },
  '/tasks/{id}/annotations': { put: { tag: 'Tasks', summary: 'Replace the item annotations (requires lock)', body: '{ annotations: AnnotationInput[] }' } },
  '/tasks/{id}/submit': { post: { tag: 'Tasks', summary: 'Submit for review (requires lock)' } },
  '/reviews': { get: { tag: 'Reviews', summary: 'Review queue (state=pending) or history (state=done)', query: ['state', 'datasetId', 'page', 'pageSize'], roles: 'ADMIN, PROJECT_MANAGER, REVIEWER' } },
  '/reviews/{id}/approve': { post: { tag: 'Reviews', summary: 'Approve a submitted task', body: '{ comment? }', roles: 'ADMIN, PROJECT_MANAGER, REVIEWER' } },
  '/reviews/{id}/reject': { post: { tag: 'Reviews', summary: 'Reject with a required comment', body: '{ comment }', roles: 'ADMIN, PROJECT_MANAGER, REVIEWER' } },
  '/analytics/overview': { get: { tag: 'Analytics', summary: 'Organization metrics (computed from the database)', query: ['days'] } },
  '/analytics/datasets/{id}': { get: { tag: 'Analytics', summary: 'Dataset metrics', query: ['days'] } },
  '/activity': { get: { tag: 'Activity', summary: 'Audit log', query: ['page', 'pageSize', 'action'], roles: 'ADMIN, PROJECT_MANAGER' } },
  '/activity/notifications': { get: { tag: 'Activity', summary: 'Notifications for the current user' } },
  '/search': { get: { tag: 'Search', summary: 'Search projects, datasets and members', query: ['q'] } },
};

const buildOperation = (path: string, op: Op) => {
  const auth = op.auth ?? 'org';
  const parameters: Record<string, unknown>[] = [];
  for (const m of path.matchAll(/\{(\w+)\}/g)) parameters.push({ name: m[1], in: 'path', required: true, schema: { type: 'string' } });
  if (auth === 'org') parameters.push({ name: 'X-Organization-Id', in: 'header', required: true, schema: { type: 'string', format: 'uuid' } });
  for (const q of op.query ?? []) parameters.push({ name: q, in: 'query', required: false, schema: { type: 'string' } });
  const description = [op.roles ? `Roles: ${op.roles}.` : '', op.body ? `Body: \`${op.body}\` (see packages/shared/src/schemas.ts).` : '']
    .filter(Boolean)
    .join(' ');
  return {
    tags: [op.tag],
    summary: op.summary,
    description: description || undefined,
    security: auth === 'none' ? [] : [{ bearerAuth: [] }],
    parameters,
    requestBody: op.multipart
      ? { content: { 'multipart/form-data': { schema: { type: 'object', properties: { files: { type: 'array', items: { type: 'string', format: 'binary' } } } } } } }
      : op.body
        ? { content: { 'application/json': { schema: { type: 'object' } } } }
        : undefined,
    responses: {
      '200': { description: 'OK' },
      '400': { $ref: '#/components/responses/Error' },
      '401': { $ref: '#/components/responses/Error' },
      '403': { $ref: '#/components/responses/Error' },
      '404': { $ref: '#/components/responses/Error' },
      '409': { $ref: '#/components/responses/Error' },
    },
  };
};

export const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'LabelFlow API',
    version: '0.1.0',
    description:
      'REST API for LabelFlow. Authenticate with `POST /auth/login`, send `Authorization: Bearer <accessToken>` and `X-Organization-Id` on organization-scoped routes. List endpoints return `{ data, meta: { page, pageSize, total, totalPages } }`; errors return `{ error: { code, message, details? } }`.',
  },
  servers: [{ url: '/api' }],
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    responses: {
      Error: {
        description: 'Error',
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: { error: { type: 'object', properties: { code: { type: 'string' }, message: { type: 'string' }, details: {} } } },
            },
          },
        },
      },
    },
  },
  paths: Object.fromEntries(
    Object.entries(routes).map(([path, ops]) => [
      path,
      Object.fromEntries(Object.entries(ops).map(([method, op]) => [method, buildOperation(path, op as Op)])),
    ]),
  ),
};
