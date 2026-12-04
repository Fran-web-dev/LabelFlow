import { boxFromPoints, normalizeBox, type AnnotationClassDto, type BBox } from '@labelflow/shared';
import { ImageOff, Maximize2, MousePointer2, SquareDashed, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { useItemBlobUrl } from '@/components/media/AuthImage';
import { Spinner } from '@/components/ui';
import { cn } from '@/lib/cn';
import { classMap, localId, type DraftAnnotation } from './draft';

type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
type Drag =
  | { type: 'draw'; x: number; y: number; cx: number; cy: number }
  | { type: 'move'; id: string; x: number; y: number; orig: BBox }
  | { type: 'resize'; id: string; handle: Handle; orig: BBox };

const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const handlePos: Record<Handle, [number, number]> = { nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5], se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5] };
const MIN = 0.004;

const resize = (b: BBox, h: Handle, x: number, y: number): BBox => {
  let x1 = b.x;
  let y1 = b.y;
  let x2 = b.x + b.width;
  let y2 = b.y + b.height;
  if (h.includes('w')) x1 = x;
  if (h.includes('e')) x2 = x;
  if (h.includes('n')) y1 = y;
  if (h.includes('s')) y2 = y;
  return boxFromPoints(x1, y1, x2, y2);
};

const ToolBtn = ({ active, onClick, label, children }: { active?: boolean; onClick: () => void; label: string; children: ReactNode }) => (
  <button onClick={onClick} title={label} aria-label={label} className={cn('rounded-md p-2 transition', active ? 'bg-brand/15 text-brand' : 'text-muted hover:bg-white/5 hover:text-ink')}>
    {children}
  </button>
);

export const ImageAnnotator = ({
  itemId,
  width,
  height,
  classes,
  annotations,
  onChange,
  activeClassId,
  selectedId,
  onSelect,
  readOnly,
}: {
  itemId: string;
  width: number;
  height: number;
  classes: AnnotationClassDto[];
  annotations: DraftAnnotation[];
  onChange: (next: DraftAnnotation[]) => void;
  activeClassId: string | null;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  readOnly: boolean;
}) => {
  const { url, isLoading, isError, retry } = useItemBlobUrl(itemId);
  const stage = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [imageFailed, setImageFailed] = useState(false);
  const [tool, setTool] = useState<'draw' | 'select'>(readOnly ? 'select' : 'draw');
  useEffect(() => setImageFailed(false), [url]);
  useEffect(() => setTool(readOnly ? 'select' : 'draw'), [readOnly]);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [preview, setPreview] = useState<BBox | null>(null);
  const classes_ = classMap(classes);
  const boxes = annotations.filter((a) => a.kind === 'BBOX' && a.bbox);

  const point = useCallback((e: { clientX: number; clientY: number }) => {
    const r = stage.current?.getBoundingClientRect();
    if (!r) return { x: 0, y: 0 };
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  }, []);

  const update = (id: string, bbox: BBox) => onChange(annotations.map((a) => (a.id === id ? { ...a, bbox } : a)));

  const onStageDown = (e: RPointerEvent) => {
    if (readOnly || e.button !== 0) return;
    const p = point(e);
    if (tool === 'draw' && activeClassId) {
      stage.current?.setPointerCapture(e.pointerId);
      setDrag({ type: 'draw', x: p.x, y: p.y, cx: p.x, cy: p.y });
      onSelect(null);
    } else onSelect(null);
  };
  const onBoxDown = (e: RPointerEvent, a: DraftAnnotation) => {
    e.stopPropagation();
    onSelect(a.id);
    if (readOnly || !a.bbox) return;
    const p = point(e);
    stage.current?.setPointerCapture(e.pointerId);
    setDrag({ type: 'move', id: a.id, x: p.x, y: p.y, orig: a.bbox });
  };
  const onHandleDown = (e: RPointerEvent, a: DraftAnnotation, handle: Handle) => {
    e.stopPropagation();
    if (readOnly || !a.bbox) return;
    stage.current?.setPointerCapture(e.pointerId);
    setDrag({ type: 'resize', id: a.id, handle, orig: a.bbox });
  };
  const onMove = (e: RPointerEvent) => {
    if (!drag) return;
    const p = point(e);
    if (drag.type === 'draw') {
      setDrag({ ...drag, cx: p.x, cy: p.y });
      setPreview(boxFromPoints(drag.x, drag.y, p.x, p.y));
    } else if (drag.type === 'move') {
      const dx = Math.min(1 - drag.orig.x - drag.orig.width, Math.max(-drag.orig.x, p.x - drag.x));
      const dy = Math.min(1 - drag.orig.y - drag.orig.height, Math.max(-drag.orig.y, p.y - drag.y));
      update(drag.id, normalizeBox({ ...drag.orig, x: drag.orig.x + dx, y: drag.orig.y + dy }));
    } else update(drag.id, resize(drag.orig, drag.handle, p.x, p.y));
  };
  const onUp = () => {
    if (drag?.type === 'draw' && preview && activeClassId && preview.width > MIN && preview.height > MIN) {
      const id = localId();
      onChange([...annotations, { id, kind: 'BBOX', classId: activeClassId, bbox: preview }]);
      onSelect(id);
    }
    if (drag?.type === 'resize') {
      const a = annotations.find((x) => x.id === drag.id);
      if (a?.bbox && (a.bbox.width < MIN || a.bbox.height < MIN)) update(drag.id, drag.orig);
    }
    setDrag(null);
    setPreview(null);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(4, z + 0.25));
      else if (e.key === '-') setZoom((z) => Math.max(0.5, z - 0.25));
      else if (e.key === '0') setZoom(1);
      else if (!readOnly && e.key.toLowerCase() === 'b') setTool('draw');
      else if (e.key.toLowerCase() === 'v') setTool('select');
      else if (!readOnly && (e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        onChange(annotations.filter((a) => a.id !== selectedId));
        onSelect(null);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [annotations, onChange, onSelect, readOnly, selectedId]);

  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex items-center gap-1">
        {!readOnly && (
          <>
            <ToolBtn active={tool === 'draw'} onClick={() => setTool('draw')} label="Draw box (B)">
              <SquareDashed className="h-4 w-4" />
            </ToolBtn>
            <ToolBtn active={tool === 'select'} onClick={() => setTool('select')} label="Select (V)">
              <MousePointer2 className="h-4 w-4" />
            </ToolBtn>
            <span className="mx-2 h-5 w-px bg-line" />
          </>
        )}
        <ToolBtn onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} label="Zoom out (-)">
          <ZoomOut className="h-4 w-4" />
        </ToolBtn>
        <span className="w-12 text-center text-xs tabular-nums text-muted">{Math.round(zoom * 100)}%</span>
        <ToolBtn onClick={() => setZoom((z) => Math.min(4, z + 0.25))} label="Zoom in (+)">
          <ZoomIn className="h-4 w-4" />
        </ToolBtn>
        <ToolBtn onClick={() => setZoom(1)} label="Fit (0)">
          <Maximize2 className="h-4 w-4" />
        </ToolBtn>
        <span className="ml-auto text-xs text-faint">
          {width}×{height}px {!readOnly && !activeClassId && '· select a class to draw'}
        </span>
      </div>
      <div className="relative min-h-0 flex-1 overflow-auto rounded-xl border border-line bg-base p-3">
        <div
          ref={stage}
          data-testid="annotation-stage"
          className={cn('relative mx-auto select-none touch-none', tool === 'draw' && !readOnly && activeClassId ? 'cursor-crosshair' : 'cursor-default')}
          style={{ width: `${zoom * 100}%`, aspectRatio: `${width} / ${height}` }}
          onPointerDown={onStageDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          {isError || imageFailed ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted" role="alert">
              <ImageOff className="h-6 w-6 text-faint" />
              <span>Image could not be loaded.</span>
              <button className="text-brand hover:underline" onClick={() => void retry()}>Try again</button>
            </div>
          ) : isLoading || !url ? (
            <div className="flex h-full items-center justify-center"><Spinner /></div>
          ) : (
            <img src={url} alt="" onError={() => setImageFailed(true)} className="pointer-events-none absolute inset-0 h-full w-full rounded-md" draggable={false} />
          )}
          {boxes.map((a) => {
            const b = a.bbox as BBox;
            const cls = classes_.get(a.classId);
            const color = cls?.color ?? '#38BDF8';
            const selected = a.id === selectedId;
            return (
              <div
                key={a.id}
                data-testid="bbox"
                onPointerDown={(e) => onBoxDown(e, a)}
                className={cn('absolute', !readOnly && 'cursor-move')}
                style={{
                  left: `${b.x * 100}%`,
                  top: `${b.y * 100}%`,
                  width: `${b.width * 100}%`,
                  height: `${b.height * 100}%`,
                  border: `2px solid ${color}`,
                  background: `${color}${selected ? '26' : '12'}`,
                  boxShadow: selected ? `0 0 0 1px ${color}, 0 0 16px ${color}` : `0 0 6px ${color}88`,
                }}
              >
                <span className={cn('chip pointer-events-none absolute left-[-2px] whitespace-nowrap bg-white/95 text-slate-900 shadow', b.y > 0.06 ? '-top-[22px]' : 'top-0')}>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
                  {cls?.name ?? 'unknown'}
                </span>
                {selected &&
                  !readOnly &&
                  HANDLES.map((h) => (
                    <span
                      key={h}
                      onPointerDown={(e) => onHandleDown(e, a, h)}
                      className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-sm border border-white bg-slate-900"
                      style={{ left: `${handlePos[h][0] * 100}%`, top: `${handlePos[h][1] * 100}%`, cursor: `${h}-resize`, borderColor: color }}
                    />
                  ))}
              </div>
            );
          })}
          {preview && (
            <div
              className="pointer-events-none absolute border-2 border-dashed"
              style={{
                left: `${preview.x * 100}%`,
                top: `${preview.y * 100}%`,
                width: `${preview.width * 100}%`,
                height: `${preview.height * 100}%`,
                borderColor: (activeClassId && classes_.get(activeClassId)?.color) || '#38BDF8',
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};
