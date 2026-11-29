import type { AnnotationClassDto, AnnotationDto, AnnotationInput, BBox, Span } from '@labelflow/shared';

export interface DraftAnnotation {
  id: string;
  kind: AnnotationInput['kind'];
  classId: string;
  bbox?: BBox;
  span?: Span;
}

let seq = 0;
export const localId = () => `local-${Date.now().toString(36)}-${(seq++).toString(36)}`;

export const fromDto = (a: AnnotationDto): DraftAnnotation => ({ id: a.id, kind: a.kind, classId: a.classId, bbox: a.bbox, span: a.span });

export const toInput = (d: DraftAnnotation): AnnotationInput => {
  if (d.kind === 'BBOX' && d.bbox) return { kind: 'BBOX', classId: d.classId, bbox: d.bbox };
  if (d.kind === 'SPAN' && d.span) return { kind: 'SPAN', classId: d.classId, span: d.span };
  return { kind: 'CLASSIFICATION', classId: d.classId };
};

export const classMap = (classes: AnnotationClassDto[]) => new Map(classes.map((c) => [c.id, c]));
