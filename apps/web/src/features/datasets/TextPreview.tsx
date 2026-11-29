import { segmentText, type AnnotationDto } from '@labelflow/shared';

export const TextPreview = ({ text, annotations, clamp = true }: { text: string; annotations: AnnotationDto[]; clamp?: boolean }) => {
  const spans = annotations.filter((a) => a.span).map((a) => ({ id: a.id, start: a.span?.start ?? 0, end: a.span?.end ?? 0 }));
  const byId = new Map(annotations.map((a) => [a.id, a]));
  const segs = segmentText(text, spans);
  return (
    <p className={clamp ? 'line-clamp-4 text-sm leading-relaxed' : 'whitespace-pre-wrap text-sm leading-relaxed'}>
      {segs.map((s) => {
        const a = s.spanIds.length ? byId.get(s.spanIds[s.spanIds.length - 1] as string) : undefined;
        return a ? (
          <mark key={s.start} className="rounded px-0.5 text-ink" style={{ background: `${a.color}33`, boxShadow: `inset 0 -2px 0 ${a.color}` }} title={a.className}>
            {s.text}
          </mark>
        ) : (
          <span key={s.start} className="text-muted">{s.text}</span>
        );
      })}
    </p>
  );
};
