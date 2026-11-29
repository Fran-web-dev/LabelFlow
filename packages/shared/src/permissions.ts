import type { Role } from './enums';

export const PERMISSIONS = {
  'org:manage': ['ADMIN'],
  'members:manage': ['ADMIN'],
  'members:read': ['ADMIN', 'PROJECT_MANAGER', 'ANNOTATOR', 'REVIEWER'],
  'project:create': ['ADMIN', 'PROJECT_MANAGER'],
  'project:update': ['ADMIN', 'PROJECT_MANAGER'],
  'project:delete': ['ADMIN'],
  'dataset:create': ['ADMIN', 'PROJECT_MANAGER'],
  'dataset:update': ['ADMIN', 'PROJECT_MANAGER'],
  'dataset:delete': ['ADMIN'],
  'dataset:upload': ['ADMIN', 'PROJECT_MANAGER'],
  'dataset:export': ['ADMIN', 'PROJECT_MANAGER', 'REVIEWER'],
  'task:create': ['ADMIN', 'PROJECT_MANAGER'],
  'task:assign': ['ADMIN', 'PROJECT_MANAGER'],
  'task:viewAll': ['ADMIN', 'PROJECT_MANAGER', 'REVIEWER'],
  'task:annotate': ['ADMIN', 'PROJECT_MANAGER', 'ANNOTATOR'],
  'review:decide': ['ADMIN', 'PROJECT_MANAGER', 'REVIEWER'],
  'analytics:read': ['ADMIN', 'PROJECT_MANAGER', 'ANNOTATOR', 'REVIEWER'],
  'activity:read': ['ADMIN', 'PROJECT_MANAGER'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export const can = (role: Role | null | undefined, permission: Permission): boolean =>
  role != null && (PERMISSIONS[permission] as readonly Role[]).includes(role);
