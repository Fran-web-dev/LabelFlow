import type { AnnotationDto } from '@labelflow/shared';
import { cn } from '@/lib/cn';
import { AuthImage } from './AuthImage';

/** Image with read-only bounding boxes and label chips, used for thumbnails and review. */
export const AnnotatedImage = ({
  itemId,
  annotations,
  className,
  showLabels = true,
  aspect = 'aspect-[16/10]',
}: {
  itemId: string;
  annotations: AnnotationDto[];
  className?: string;
  showLabels?: boolean;
  aspect?: string;
}) => {
  const boxes = annotations.filter((a) => a.bbox);
  const labels = annotations.filter((a) => a.kind === 'CLASSIFICATION');
  return (
    <div className={cn('relative overflow-hidden bg-surface', aspect, className)}>
      <AuthImage itemId={itemId} className="absolute inset-0 h-full w-full object-fill" />
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
        {boxes.map((a) => (
          <rect
            key={a.id}
            x={a.bbox?.x}
            y={a.bbox?.y}
            width={a.bbox?.width}
            height={a.bbox?.height}
            fill={a.color}
            fillOpacity="0.08"
            stroke={a.color}
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            style={{ filter: `drop-shadow(0 0 3px ${a.color})` }}
          />
        ))}
      </svg>
      {showLabels &&
        boxes.map((a) => (
          <span
            key={a.id}
            className={cn('chip absolute bg-white/95 text-slate-900 shadow', (a.bbox?.y ?? 0) > 0.07 && '-translate-y-full')}
            style={{ left: `${(a.bbox?.x ?? 0) * 100}%`, top: `${(a.bbox?.y ?? 0) * 100}%` }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: a.color }} />
            {a.className}
          </span>
        ))}
      {labels.length > 0 && (
        <div className="absolute left-2 top-2 flex flex-wrap gap-1">
          {labels.map((a) => (
            <span key={a.id} className="chip bg-white/95 text-slate-900 shadow">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: a.color }} />
              {a.className}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
