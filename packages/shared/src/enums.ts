export const ROLES = ['ADMIN', 'PROJECT_MANAGER', 'ANNOTATOR', 'REVIEWER'] as const;
export type Role = (typeof ROLES)[number];

export const DATA_TYPES = ['IMAGE', 'TEXT'] as const;
export type DataType = (typeof DATA_TYPES)[number];

export const TASK_TYPES = [
  'OBJECT_DETECTION',
  'IMAGE_CLASSIFICATION',
  'NER',
  'TEXT_CLASSIFICATION',
  'SENTIMENT',
] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const TASK_TYPES_BY_DATA_TYPE: Record<DataType, readonly TaskType[]> = {
  IMAGE: ['OBJECT_DETECTION', 'IMAGE_CLASSIFICATION'],
  TEXT: ['NER', 'TEXT_CLASSIFICATION', 'SENTIMENT'],
};

export const TASK_STATUSES = ['PENDING', 'IN_PROGRESS', 'SUBMITTED', 'APPROVED', 'REJECTED'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const ITEM_STATUSES = ['UNLABELED', 'IN_PROGRESS', 'SUBMITTED', 'APPROVED', 'REJECTED'] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const ANNOTATION_KINDS = ['BBOX', 'CLASSIFICATION', 'SPAN'] as const;
export type AnnotationKind = (typeof ANNOTATION_KINDS)[number];

export const EXPORT_FORMATS = ['JSON', 'JSONL', 'CSV', 'ZIP', 'YOLO', 'PYTORCH'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Admin',
  PROJECT_MANAGER: 'Project manager',
  ANNOTATOR: 'Annotator',
  REVIEWER: 'Reviewer',
};

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  OBJECT_DETECTION: 'Object detection',
  IMAGE_CLASSIFICATION: 'Image classification',
  NER: 'Named entity recognition',
  TEXT_CLASSIFICATION: 'Intent / text classification',
  SENTIMENT: 'Sentiment classification',
};

export const annotationKindForTaskType = (taskType: TaskType): AnnotationKind => {
  switch (taskType) {
    case 'OBJECT_DETECTION':
      return 'BBOX';
    case 'NER':
      return 'SPAN';
    default:
      return 'CLASSIFICATION';
  }
};
