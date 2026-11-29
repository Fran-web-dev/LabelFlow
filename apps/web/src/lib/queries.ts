import type {
  ActivityDto,
  AnalyticsOverviewDto,
  DatasetAnalyticsDto,
  DatasetDto,
  DatasetItemDto,
  DatasetVersionDto,
  ExportDto,
  InvitationDto,
  MemberDto,
  OrganizationDto,
  Paginated,
  ProjectDto,
  ReviewDto,
  SearchResultDto,
  TaskDetailDto,
  TaskDto,
} from '@labelflow/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useAuth } from '@/stores/auth';
import { api } from './api';

type Q = Record<string, string | number | boolean | undefined | null>;

const useOrgKey = () => useAuth((s) => s.orgId);

export const useOrganizations = () => useQuery({ queryKey: ['organizations'], queryFn: () => api.get<OrganizationDto[]>('/organizations') });

export const useMembers = () => {
  const org = useOrgKey();
  return useQuery({ queryKey: [org, 'members'], queryFn: () => api.get<MemberDto[]>(`/organizations/${org}/members`), enabled: !!org });
};
export const useInvitations = (enabled: boolean) => {
  const org = useOrgKey();
  return useQuery({
    queryKey: [org, 'invitations'],
    queryFn: () => api.get<InvitationDto[]>(`/organizations/${org}/invitations`),
    enabled: !!org && enabled,
  });
};

export const useProjects = (q?: string) => {
  const org = useOrgKey();
  return useQuery({ queryKey: [org, 'projects', q], queryFn: () => api.get<ProjectDto[]>('/projects', { q }), enabled: !!org });
};
export const useProject = (id: string) => {
  const org = useOrgKey();
  return useQuery({ queryKey: [org, 'project', id], queryFn: () => api.get<ProjectDto>(`/projects/${id}`), enabled: !!org });
};

export const useDatasets = (query: Q) => {
  const org = useOrgKey();
  return useQuery({
    queryKey: [org, 'datasets', query],
    queryFn: () => api.get<Paginated<DatasetDto>>('/datasets', query),
    enabled: !!org,
    placeholderData: keepPreviousData,
  });
};
export const useDataset = (id: string) => {
  const org = useOrgKey();
  return useQuery({ queryKey: [org, 'dataset', id], queryFn: () => api.get<DatasetDto>(`/datasets/${id}`), enabled: !!org });
};
export type ItemWithTask = DatasetItemDto & { taskId: string | null };
export const useItems = (datasetId: string, query: Q) => {
  const org = useOrgKey();
  return useQuery({
    queryKey: [org, 'items', datasetId, query],
    queryFn: () => api.get<Paginated<ItemWithTask>>(`/datasets/${datasetId}/items`, query),
    enabled: !!org && !!datasetId,
    placeholderData: keepPreviousData,
  });
};
export const useVersions = (datasetId: string) => {
  const org = useOrgKey();
  return useQuery({ queryKey: [org, 'versions', datasetId], queryFn: () => api.get<DatasetVersionDto[]>(`/datasets/${datasetId}/versions`), enabled: !!org });
};
export const useExports = (datasetId: string) => {
  const org = useOrgKey();
  return useQuery({ queryKey: [org, 'exports', datasetId], queryFn: () => api.get<ExportDto[]>(`/datasets/${datasetId}/exports`), enabled: !!org });
};

export const useTasks = (query: Q) => {
  const org = useOrgKey();
  return useQuery({
    queryKey: [org, 'tasks', query],
    queryFn: () => api.get<Paginated<TaskDto>>('/tasks', query),
    enabled: !!org,
    placeholderData: keepPreviousData,
  });
};
export const useTask = (id: string) => {
  const org = useOrgKey();
  return useQuery({ queryKey: [org, 'task', id], queryFn: () => api.get<TaskDetailDto>(`/tasks/${id}`), enabled: !!org && !!id });
};
export const useReviewQueue = (query: Q) => {
  const org = useOrgKey();
  return useQuery({
    queryKey: [org, 'reviews', query],
    queryFn: () => api.get<Paginated<TaskDto>>('/reviews', query),
    enabled: !!org,
    placeholderData: keepPreviousData,
  });
};
export type { ReviewDto };

export const useOverview = (days = 30, enabled = true) => {
  const org = useOrgKey();
  return useQuery({
    queryKey: [org, 'analytics', 'overview', days],
    queryFn: () => api.get<AnalyticsOverviewDto>('/analytics/overview', { days }),
    enabled: !!org && enabled,
  });
};
export const useDatasetAnalytics = (id: string, days = 30) => {
  const org = useOrgKey();
  return useQuery({
    queryKey: [org, 'analytics', 'dataset', id, days],
    queryFn: () => api.get<DatasetAnalyticsDto>(`/analytics/datasets/${id}`, { days }),
    enabled: !!org,
  });
};

export const useActivity = (query: Q, enabled = true) => {
  const org = useOrgKey();
  return useQuery({
    queryKey: [org, 'activity', query],
    queryFn: () => api.get<Paginated<ActivityDto>>('/activity', query),
    enabled: !!org && enabled,
    placeholderData: keepPreviousData,
  });
};
export const useNotifications = () => {
  const org = useOrgKey();
  return useQuery({
    queryKey: [org, 'notifications'],
    queryFn: () => api.get<ActivityDto[]>('/activity/notifications'),
    enabled: !!org,
    refetchInterval: 60_000,
  });
};
export const useSearch = (q: string) => {
  const org = useOrgKey();
  return useQuery({
    queryKey: [org, 'search', q],
    queryFn: () => api.get<SearchResultDto>('/search', { q }),
    enabled: !!org && q.trim().length > 1,
    staleTime: 10_000,
  });
};
