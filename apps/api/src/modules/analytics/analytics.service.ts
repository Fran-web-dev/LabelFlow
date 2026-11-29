import {
  ITEM_STATUSES,
  TASK_STATUSES,
  type AnalyticsOverviewDto,
  type AnnotatorStat,
  type DatasetAnalyticsDto,
  type ItemStatus,
  type QualityMetrics,
  type TaskStatus,
  type TimePoint,
} from '@labelflow/shared';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import type { Ctx } from '../../middleware/auth';
import { getDatasetOrThrow } from '../datasets/datasets.service';

const zero = <K extends string>(keys: readonly K[]): Record<K, number> =>
  Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;

const ratio = (n: number, d: number): number | null => (d > 0 ? Math.round((n / d) * 10_000) / 100 : null);

const activitySeries = async (orgId: string, datasetId: string | null, days: number): Promise<TimePoint[]> => {
  const dsAnn = datasetId ? Prisma.sql`AND i."datasetId" = ${datasetId}::uuid` : Prisma.empty;
  const dsTask = datasetId ? Prisma.sql`AND t."datasetId" = ${datasetId}::uuid` : Prisma.empty;
  const rows = await prisma.$queryRaw<{ day: Date; annotations: bigint; submissions: bigint; reviews: bigint }[]>`
    WITH days AS (
      SELECT generate_series(date_trunc('day', now()) - (${days - 1}::int * interval '1 day'), date_trunc('day', now()), interval '1 day') AS day
    ),
    ann AS (
      SELECT date_trunc('day', a."createdAt") AS day, count(*) AS n
      FROM "Annotation" a JOIN "DatasetItem" i ON i.id = a."itemId"
      WHERE a."organizationId" = ${orgId}::uuid AND a."createdAt" >= now() - (${days}::int * interval '1 day') ${dsAnn}
      GROUP BY 1
    ),
    sub AS (
      SELECT date_trunc('day', l."createdAt") AS day, count(*) AS n
      FROM "ActivityLog" l JOIN "AnnotationTask" t ON t.id::text = l."entityId"
      WHERE l."organizationId" = ${orgId}::uuid AND l.action = 'task.submitted' AND l."createdAt" >= now() - (${days}::int * interval '1 day') ${dsTask}
      GROUP BY 1
    ),
    rev AS (
      SELECT date_trunc('day', r."createdAt") AS day, count(*) AS n
      FROM "Review" r JOIN "AnnotationTask" t ON t.id = r."taskId"
      WHERE t."organizationId" = ${orgId}::uuid AND r."createdAt" >= now() - (${days}::int * interval '1 day') ${dsTask}
      GROUP BY 1
    )
    SELECT d.day, COALESCE(ann.n, 0) AS annotations, COALESCE(sub.n, 0) AS submissions, COALESCE(rev.n, 0) AS reviews
    FROM days d
    LEFT JOIN ann ON ann.day = d.day
    LEFT JOIN sub ON sub.day = d.day
    LEFT JOIN rev ON rev.day = d.day
    ORDER BY d.day ASC`;
  return rows.map((r) => ({
    date: r.day.toISOString().slice(0, 10),
    annotations: Number(r.annotations),
    submissions: Number(r.submissions),
    reviews: Number(r.reviews),
  }));
};

const annotatorStats = async (orgId: string, datasetId: string | null): Promise<AnnotatorStat[]> => {
  const taskWhere: Prisma.AnnotationTaskWhereInput = { organizationId: orgId, ...(datasetId ? { datasetId } : {}) };
  const [members, annotations, submitted, reviews] = await Promise.all([
    prisma.organizationMember.findMany({ where: { organizationId: orgId }, include: { user: { select: { name: true } } } }),
    prisma.annotation.groupBy({
      by: ['createdById'],
      where: { organizationId: orgId, deletedAt: null, item: { deletedAt: null, ...(datasetId ? { datasetId } : {}) } },
      _count: { _all: true },
    }),
    prisma.annotationTask.groupBy({
      by: ['assigneeId'],
      where: { ...taskWhere, status: { in: ['SUBMITTED', 'APPROVED', 'REJECTED'] } },
      _count: { _all: true },
    }),
    prisma.review.findMany({ where: { task: taskWhere }, select: { decision: true, task: { select: { assigneeId: true } } } }),
  ]);
  const ann = new Map(annotations.map((a) => [a.createdById, a._count._all]));
  const sub = new Map(submitted.map((s) => [s.assigneeId, s._count._all]));
  return members
    .map((m) => {
      const mine = reviews.filter((r) => r.task.assigneeId === m.userId);
      const approved = mine.filter((r) => r.decision === 'APPROVED').length;
      const rejected = mine.length - approved;
      return {
        userId: m.userId,
        name: m.user.name,
        role: m.role,
        annotations: ann.get(m.userId) ?? 0,
        submitted: sub.get(m.userId) ?? 0,
        approved,
        rejected,
        approvalRate: ratio(approved, approved + rejected),
      };
    })
    .filter((s) => s.annotations > 0 || s.submitted > 0 || s.role === 'ANNOTATOR')
    .sort((a, b) => b.annotations - a.annotations);
};

const quality = async (orgId: string, datasetId: string | null, items: number, approvedItems: number): Promise<QualityMetrics> => {
  const where: Prisma.ReviewWhereInput = { task: { organizationId: orgId, ...(datasetId ? { datasetId } : {}) } };
  const [byDecision, avg] = await Promise.all([
    prisma.review.groupBy({ by: ['decision'], where, _count: { _all: true } }),
    prisma.review.aggregate({ where, _avg: { reviewSeconds: true } }),
  ]);
  const approved = byDecision.find((d) => d.decision === 'APPROVED')?._count._all ?? 0;
  const rejected = byDecision.find((d) => d.decision === 'REJECTED')?._count._all ?? 0;
  const reviewed = approved + rejected;
  return {
    approvalRate: ratio(approved, reviewed),
    rejectionRate: ratio(rejected, reviewed),
    completionRate: ratio(approvedItems, items),
    avgReviewSeconds: avg._avg.reviewSeconds === null ? null : Math.round(avg._avg.reviewSeconds),
    reviewedCount: reviewed,
    interAnnotatorAgreement: {
      metric: 'cohens_kappa',
      value: null,
      reason: 'Not computed: it needs items labeled independently by two or more annotators, and each item currently has a single annotator.',
    },
  };
};

const statusMaps = async (orgId: string, datasetId: string | null) => {
  const [itemGroups, taskGroups] = await Promise.all([
    prisma.datasetItem.groupBy({
      by: ['status'],
      where: { organizationId: orgId, deletedAt: null, dataset: { deletedAt: null, project: { deletedAt: null } }, ...(datasetId ? { datasetId } : {}) },
      _count: { _all: true },
    }),
    prisma.annotationTask.groupBy({
      by: ['status'],
      where: { organizationId: orgId, item: { deletedAt: null }, dataset: { deletedAt: null, project: { deletedAt: null } }, ...(datasetId ? { datasetId } : {}) },
      _count: { _all: true },
    }),
  ]);
  const itemStatus = zero<ItemStatus>(ITEM_STATUSES);
  for (const g of itemGroups) itemStatus[g.status] = g._count._all;
  const taskStatus = zero<TaskStatus>(TASK_STATUSES);
  for (const g of taskGroups) taskStatus[g.status] = g._count._all;
  return { itemStatus, taskStatus };
};

const classDistribution = async (orgId: string, datasetId: string | null) => {
  const groups = await prisma.annotation.groupBy({
    by: ['classId'],
    where: {
      organizationId: orgId,
      deletedAt: null,
      item: { deletedAt: null, dataset: { deletedAt: null, project: { deletedAt: null } }, ...(datasetId ? { datasetId } : {}) },
    },
    _count: { _all: true },
  });
  const classes = await prisma.annotationClass.findMany({
    where: { id: { in: groups.map((g) => g.classId) } },
    include: { dataset: { select: { name: true } } },
  });
  const byId = new Map(classes.map((k) => [k.id, k]));
  return groups
    .map((g) => {
      const k = byId.get(g.classId);
      return { classId: g.classId, name: k?.name ?? 'unknown', color: k?.color ?? '#64748b', dataset: k?.dataset.name ?? '', count: g._count._all };
    })
    .sort((a, b) => b.count - a.count);
};

export const overview = async (c: Ctx, days = 30): Promise<AnalyticsOverviewDto> => {
  const live = { organizationId: c.orgId, deletedAt: null, project: { deletedAt: null } } as const;
  const [datasets, projects, members, annotations, maps, activity, classes, datasetRows, annotators] = await Promise.all([
    prisma.dataset.count({ where: live }),
    prisma.project.count({ where: { organizationId: c.orgId, deletedAt: null } }),
    prisma.organizationMember.count({ where: { organizationId: c.orgId } }),
    prisma.annotation.count({ where: { organizationId: c.orgId, deletedAt: null, item: { deletedAt: null, dataset: { deletedAt: null } } } }),
    statusMaps(c.orgId, null),
    activitySeries(c.orgId, null, days),
    classDistribution(c.orgId, null),
    prisma.dataset.findMany({ where: live, select: { id: true, name: true, dataType: true }, orderBy: { updatedAt: 'desc' } }),
    annotatorStats(c.orgId, null),
  ]);
  const progress = datasetRows.length
    ? await prisma.datasetItem.groupBy({
        by: ['datasetId', 'status'],
        where: { datasetId: { in: datasetRows.map((d) => d.id) }, deletedAt: null },
        _count: { _all: true },
      })
    : [];
  const { itemStatus, taskStatus } = maps;
  const items = Object.values(itemStatus).reduce((s, n) => s + n, 0);
  const annotatedItems = itemStatus.SUBMITTED + itemStatus.APPROVED;
  return {
    totals: {
      datasets,
      projects,
      items,
      annotatedItems,
      pendingItems: items - annotatedItems,
      annotations,
      completedTasks: taskStatus.APPROVED,
      rejectedTasks: taskStatus.REJECTED,
      openTasks: taskStatus.PENDING + taskStatus.IN_PROGRESS,
      members,
    },
    completionPercent: ratio(itemStatus.APPROVED, items),
    taskStatus,
    itemStatus,
    activity,
    classDistribution: classes.slice(0, 24),
    datasetProgress: datasetRows.map((d) => {
      const mine = progress.filter((p) => p.datasetId === d.id);
      const sum = (s: ItemStatus[]) => mine.filter((p) => s.includes(p.status)).reduce((a, p) => a + p._count._all, 0);
      return {
        id: d.id,
        name: d.name,
        dataType: d.dataType,
        items: sum([...ITEM_STATUSES]),
        annotated: sum(['SUBMITTED', 'APPROVED']),
        approved: sum(['APPROVED']),
      };
    }),
    annotators,
    quality: await quality(c.orgId, null, items, itemStatus.APPROVED),
  };
};

export const datasetAnalytics = async (c: Ctx, datasetId: string, days = 30): Promise<DatasetAnalyticsDto> => {
  const d = await getDatasetOrThrow(c.orgId, datasetId);
  const [maps, activity, classes, annotators] = await Promise.all([
    statusMaps(c.orgId, datasetId),
    activitySeries(c.orgId, datasetId, days),
    classDistribution(c.orgId, datasetId),
    annotatorStats(c.orgId, datasetId),
  ]);
  const items = Object.values(maps.itemStatus).reduce((s, n) => s + n, 0);
  return {
    dataset: { id: d.id, name: d.name },
    items,
    itemStatus: maps.itemStatus,
    taskStatus: maps.taskStatus,
    classDistribution: classes.map(({ dataset: _d, ...rest }) => rest),
    activity,
    annotators,
    quality: await quality(c.orgId, datasetId, items, maps.itemStatus.APPROVED),
  };
};
