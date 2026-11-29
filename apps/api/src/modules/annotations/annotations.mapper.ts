import type { AnnotationDto, BBox, Span } from '@labelflow/shared';
import type { Annotation, AnnotationClass, Prisma } from '@prisma/client';

export interface AnnotationData {
  bbox?: BBox;
  span?: Span;
}

const isRecord = (v: Prisma.JsonValue | undefined): v is Prisma.JsonObject => typeof v === 'object' && v !== null && !Array.isArray(v);

export const readData = (value: Prisma.JsonValue): AnnotationData => {
  if (!isRecord(value)) return {};
  const out: AnnotationData = {};
  const b = value.bbox;
  if (isRecord(b) && typeof b.x === 'number' && typeof b.y === 'number' && typeof b.width === 'number' && typeof b.height === 'number') {
    out.bbox = { x: b.x, y: b.y, width: b.width, height: b.height };
  }
  const s = value.span;
  if (isRecord(s) && typeof s.start === 'number' && typeof s.end === 'number' && typeof s.text === 'string') {
    out.span = { start: s.start, end: s.end, text: s.text };
  }
  return out;
};

export const toAnnotationDto = (
  a: Annotation & { class: Pick<AnnotationClass, 'name' | 'color'>; createdBy: { name: string } },
): AnnotationDto => ({
  id: a.id,
  kind: a.kind,
  classId: a.classId,
  className: a.class.name,
  color: a.class.color,
  ...readData(a.data),
  createdBy: a.createdBy.name,
  updatedAt: a.updatedAt.toISOString(),
});

export const annotationInclude = {
  class: { select: { name: true, color: true } },
  createdBy: { select: { name: true } },
} as const;
