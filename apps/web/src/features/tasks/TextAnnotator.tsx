import { segmentText, type AnnotationClassDto } from '@labelflow/shared';
import { useRef } from 'react';
import { toast } from '@/components/ui';
import { cn } from '@/lib/cn';
import { classMap, localId, type DraftAnnotation } from './draft';

/** Maps a DOM selection to character offsets using the data-start attribute of each rendered segment. */
const offsetOf = (node: Node, offset: number): number | null => {
  const el = (node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element))?.closest<HTMLElement>('[data-start]');
  if (!el) return null;
  return Number(el.dataset.start) + (node.nodeType === Node.TEXT_NODE ? offset : 0);
};

export const TextAnnotator = ({
  text,
  classes,
  annotations,
  onChange,
  activeClassId,
  selectedId,
  onSelect,
  readOnly,
}: {
  text: string;
  classes: AnnotationClassDto[];
  annotations: DraftAnnotation[];
  onChange: (next: DraftAnnotation[]) => void;
  activeClassId: string | null;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  readOnly: boolean;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const cmap = classMap(classes);
  const spans = annotations.filter((a) => a.kind === 'SPAN' && a.span);
  const segments = segmentText(text, spans.map((a) => ({ id: a.id, start: a.span?.start ?? 0, end: a.span?.end ?? 0 })));

  const onMouseUp = () => {
    if (readOnly) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.anchorNode || !sel.focusNode || !ref.current?.contains(sel.anchorNode)) return;
    const a = offsetOf(sel.anchorNode, sel.anchorOffset);
    const b = offsetOf(sel.focusNode, sel.focusOffset);
    sel.removeAllRanges();
    if (a === null || b === null) return;
    let start = Math.min(a, b);
    let end = Math.max(a, b);
    while (start < end && /\s/.test(text[start] ?? '')) start++;
    while (end > start && /\s/.test(text[end - 1] ?? '')) end--;
    if (end <= start) return;
    if (!activeClassId) {
      toast.error('Select a label first');
      return;
    }
    if (spans.some((s) => s.span?.start === start && s.span?.end === end && s.classId === activeClassId)) return;
    const id = localId();
    onChange([...annotations, { id, kind: 'SPAN', classId: activeClassId, span: { start, end, text: text.slice(start, end) } }]);
    onSelect(id);
  };

  return (
    <div className="h-full overflow-y-auto rounded-xl2 bg-black/20 p-6 shadow-glow ring-1 ring-brand/40">
      <div ref={ref} onMouseUp={onMouseUp} data-testid="text-stage" className={cn('whitespace-pre-wrap text-[17px] leading-[2.1]', !readOnly && 'cursor-text')}>
        {segments.map((s) => {
          const top = s.spanIds.length ? annotations.find((a) => a.id === s.spanIds[s.spanIds.length - 1]) : undefined;
          const cls = top ? cmap.get(top.classId) : undefined;
          if (!top || !cls)
            return (
              <span key={s.start} data-start={s.start}>
                {s.text}
              </span>
            );
          const selected = s.spanIds.includes(selectedId ?? '');
          return (
            <mark
              key={s.start}
              data-start={s.start}
              onClick={() => onSelect(top.id)}
              title={cls.name}
              className="cursor-pointer rounded px-0.5 text-ink"
              style={{
                background: `${cls.color}${selected ? '55' : '2e'}`,
                boxShadow: `inset 0 -2px 0 ${cls.color}${selected ? ', 0 0 10px ' + cls.color : ''}`,
              }}
            >
              {s.text}
            </mark>
          );
        })}
      </div>
    </div>
  );
};
