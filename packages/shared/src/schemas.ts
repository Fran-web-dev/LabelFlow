import { z } from 'zod';
import { DATA_TYPES, EXPORT_FORMATS, PRIORITIES, ROLES, TASK_STATUSES, TASK_TYPES } from './enums';

const unit = z.number().finite().min(0).max(1);

export const bboxSchema = z
  .object({ x: unit, y: unit, width: unit, height: unit })
  .refine((b) => b.width > 0 && b.height > 0, { message: 'Box must have a positive size' })
  .refine((b) => b.x + b.width <= 1.000001 && b.y + b.height <= 1.000001, {
    message: 'Box must lie inside the image',
  });
export type BBox = z.infer<typeof bboxSchema>;

export const spanSchema = z
  .object({ start: z.number().int().min(0), end: z.number().int().min(1), text: z.string().min(1) })
  .refine((s) => s.end > s.start, { message: 'Span end must be after start' })
  .refine((s) => s.text.length === s.end - s.start, { message: 'Span text must match offsets' });
export type Span = z.infer<typeof spanSchema>;

export const annotationInputSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('BBOX'), classId: z.string().uuid(), bbox: bboxSchema }),
  z.object({ kind: z.literal('SPAN'), classId: z.string().uuid(), span: spanSchema }),
  z.object({ kind: z.literal('CLASSIFICATION'), classId: z.string().uuid() }),
]);
export type AnnotationInput = z.infer<typeof annotationInputSchema>;

export const saveAnnotationsSchema = z.object({
  itemId: z.string().uuid(),
  annotations: z.array(annotationInputSchema).max(500),
});
export type SaveAnnotationsInput = z.infer<typeof saveAnnotationsSchema>;

export const createAnnotationSchema = z.object({ itemId: z.string().uuid(), taskId: z.string().uuid().optional() }).and(annotationInputSchema);
export const updateAnnotationSchema = z.object({
  classId: z.string().uuid().optional(),
  bbox: bboxSchema.optional(),
  span: spanSchema.optional(),
});

const password = z
  .string()
  .min(8, 'At least 8 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'Include a letter')
  .regex(/[0-9]/, 'Include a number');

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
  password,
  organizationName: z.string().trim().min(2).max(80).optional(),
  inviteToken: z.string().min(10).optional(),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const updateProfileSchema = z.object({ name: z.string().trim().min(2).max(80) });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: password });

export const createOrganizationSchema = z.object({ name: z.string().trim().min(2).max(80) });
export const createInvitationSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(ROLES),
});
export const updateMemberSchema = z.object({ role: z.enum(ROLES) });

export const createProjectSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional().default(''),
});
export const updateProjectSchema = createProjectSchema.partial();

const classSchema = z.object({
  name: z.string().trim().min(1).max(50),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export const createDatasetSchema = z.object({
  projectId: z.string().uuid(),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional().default(''),
  dataType: z.enum(DATA_TYPES),
  taskType: z.enum(TASK_TYPES),
  classes: z.array(classSchema).max(100).default([]),
});
export type CreateDatasetInput = z.infer<typeof createDatasetSchema>;
export const updateDatasetSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(1000).optional(),
  projectId: z.string().uuid().optional(),
});
export const createClassSchema = classSchema;
export const createClassesSchema = z.object({ classes: z.array(classSchema).min(1).max(100) });
export const updateClassSchema = classSchema.partial();

export const createTasksSchema = z.object({
  datasetId: z.string().uuid(),
  itemIds: z.array(z.string().uuid()).max(5000).optional(),
  priority: z.enum(PRIORITIES).default('MEDIUM'),
  dueDate: z.string().datetime().optional(),
  assigneeId: z.string().uuid().optional(),
});
export const assignTaskSchema = z.object({ assigneeId: z.string().uuid().nullable() });
export const updateTaskSchema = z.object({
  priority: z.enum(PRIORITIES).optional(),
  dueDate: z.string().datetime().nullable().optional(),
});
export const rejectSchema = z.object({ comment: z.string().trim().min(3).max(2000) });
export const approveSchema = z.object({ comment: z.string().trim().max(2000).optional() });

export const exportSchema = z.object({
  format: z.enum(EXPORT_FORMATS),
  trainingPackage: z.boolean().default(false),
  trainingFormat: z.enum(['LABELFLOW', 'YOLO', 'PYTORCH']).optional(),
  approvedOnly: z.boolean().default(false),
  classIds: z.array(z.string().uuid()).optional(),
  version: z.number().int().positive().optional(),
});
export type ExportInput = z.infer<typeof exportSchema>;

export const createVersionSchema = z.object({ note: z.string().trim().max(500).optional().default('') });

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.string().max(40).optional(),
  order: z.enum(['asc', 'desc']).default('desc'),
  q: z.string().trim().max(100).optional(),
});

export const taskQuerySchema = paginationSchema.extend({
  status: z.enum(TASK_STATUSES).optional(),
  datasetId: z.string().uuid().optional(),
  mine: z.coerce.boolean().optional(),
  priority: z.enum(PRIORITIES).optional(),
});
