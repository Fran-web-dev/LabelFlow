import type {
  AnnotationKind,
  DataType,
  ExportFormat,
  ItemStatus,
  Priority,
  Role,
  TaskStatus,
  TaskType,
} from './enums';
import type { BBox, Span } from './schemas';

export interface ApiError {
  error: { code: string; message: string; details?: unknown };
}
export interface Paginated<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface UserDto {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}
export interface MembershipDto {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  role: Role;
}
export interface MeDto {
  user: UserDto;
  memberships: MembershipDto[];
}
export interface AuthResponse {
  accessToken: string;
  user: UserDto;
  memberships: MembershipDto[];
}

export interface OrganizationDto {
  id: string;
  name: string;
  slug: string;
  role: Role;
  memberCount: number;
  projectCount: number;
  createdAt: string;
}
export interface MemberDto {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: Role;
  joinedAt: string;
}
export interface InvitationDto {
  id: string;
  email: string;
  role: Role;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
  invitedBy: string;
  inviteUrl?: string;
}

export interface ProjectDto {
  id: string;
  name: string;
  description: string;
  datasetCount: number;
  itemCount: number;
  completedItems: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AnnotationClassDto {
  id: string;
  name: string;
  color: string;
  annotationCount?: number;
}

export interface DatasetDto {
  id: string;
  name: string;
  description: string;
  dataType: DataType;
  taskType: TaskType;
  projectId: string;
  projectName: string;
  owner: { id: string; name: string };
  itemCount: number;
  annotatedCount: number;
  approvedCount: number;
  annotationStatus: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
  version: number;
  classes: AnnotationClassDto[];
  createdAt: string;
  updatedAt: string;
}

export interface AnnotationDto {
  id: string;
  kind: AnnotationKind;
  classId: string;
  className: string;
  color: string;
  bbox?: BBox;
  span?: Span;
  createdBy: string;
  updatedAt: string;
}

export interface DatasetItemDto {
  id: string;
  datasetId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  text: string | null;
  status: ItemStatus;
  annotationCount: number;
  annotations?: AnnotationDto[];
  createdAt: string;
}

export interface TaskDto {
  id: string;
  status: TaskStatus;
  priority: Priority;
  dueDate: string | null;
  dataset: { id: string; name: string; dataType: DataType; taskType: TaskType };
  item: { id: string; fileName: string };
  assignee: { id: string; name: string } | null;
  lockedBy: { id: string; name: string } | null;
  lockExpiresAt: string | null;
  submittedAt: string | null;
  lastReview: { decision: 'APPROVED' | 'REJECTED'; comment: string; reviewer: string; createdAt: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskDetailDto extends TaskDto {
  itemDetail: DatasetItemDto;
  classes: AnnotationClassDto[];
  history: ReviewDto[];
  canEdit: boolean;
  neighbors: { prevId: string | null; nextId: string | null };
}

export interface ReviewDto {
  id: string;
  taskId: string;
  decision: 'APPROVED' | 'REJECTED';
  comment: string;
  reviewer: { id: string; name: string };
  reviewSeconds: number | null;
  createdAt: string;
}

export interface DatasetVersionDto {
  id: string;
  version: number;
  note: string;
  itemCount: number;
  annotationCount: number;
  createdBy: string;
  createdAt: string;
}

export interface ExportDto {
  id: string;
  datasetId: string;
  format: ExportFormat;
  status: 'COMPLETED' | 'FAILED';
  itemCount: number;
  annotationCount: number;
  sizeBytes: number;
  options: { approvedOnly: boolean; classIds?: string[]; version?: number; trainingPackage?: boolean; trainingFormat?: 'LABELFLOW' | 'YOLO' | 'PYTORCH' };
  createdBy: string;
  createdAt: string;
}

export interface ActivityDto {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actor: { id: string; name: string } | null;
  meta: Record<string, unknown>;
  createdAt: string;
}

export interface TimePoint {
  date: string;
  annotations: number;
  submissions: number;
  reviews: number;
}

export interface AnnotatorStat {
  userId: string;
  name: string;
  role: Role;
  annotations: number;
  submitted: number;
  approved: number;
  rejected: number;
  approvalRate: number | null;
}

export interface QualityMetrics {
  approvalRate: number | null;
  rejectionRate: number | null;
  completionRate: number | null;
  avgReviewSeconds: number | null;
  reviewedCount: number;
  interAnnotatorAgreement: { metric: 'cohens_kappa'; value: number | null; reason: string };
}

export interface AnalyticsOverviewDto {
  totals: {
    datasets: number;
    projects: number;
    items: number;
    annotatedItems: number;
    pendingItems: number;
    annotations: number;
    completedTasks: number;
    rejectedTasks: number;
    openTasks: number;
    members: number;
  };
  completionPercent: number | null;
  taskStatus: Record<TaskStatus, number>;
  itemStatus: Record<ItemStatus, number>;
  activity: TimePoint[];
  classDistribution: { classId: string; name: string; color: string; dataset: string; count: number }[];
  datasetProgress: { id: string; name: string; dataType: DataType; items: number; annotated: number; approved: number }[];
  annotators: AnnotatorStat[];
  quality: QualityMetrics;
}

export interface DatasetAnalyticsDto {
  dataset: { id: string; name: string };
  items: number;
  itemStatus: Record<ItemStatus, number>;
  taskStatus: Record<TaskStatus, number>;
  classDistribution: { classId: string; name: string; color: string; count: number }[];
  activity: TimePoint[];
  annotators: AnnotatorStat[];
  quality: QualityMetrics;
}

export interface SearchResultDto {
  projects: { id: string; name: string }[];
  datasets: { id: string; name: string; dataType: DataType }[];
  members: { id: string; name: string; email: string }[];
}
