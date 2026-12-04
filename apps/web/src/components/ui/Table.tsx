import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './Button';

export const Table = ({ head, children, className }: { head: ReactNode[]; children: ReactNode; className?: string }) => (
  <div className={cn('overflow-x-auto', className)}>
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b border-line text-[11px] uppercase tracking-wide text-faint">
          {head.map((h, i) => (
            <th key={i} className="whitespace-nowrap px-3 py-2.5 font-medium first:pl-0 last:pr-0">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-line/70">{children}</tbody>
    </table>
  </div>
);

export const Td = ({ children, className }: { children: ReactNode; className?: string }) => (
  <td className={cn('px-3 py-3 align-middle first:pl-0 last:pr-0', className)}>{children}</td>
);

export const Pagination = ({ page, totalPages, total, onPage }: { page: number; totalPages: number; total: number; onPage: (p: number) => void }) => (
  <div className="mt-4 flex items-center justify-between text-xs text-muted">
    <span>
      {total} result{total === 1 ? '' : 's'}
    </span>
    <div className="flex items-center gap-2">
      <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <span className="tabular-nums">
        {page} / {totalPages}
      </span>
      <Button variant="ghost" size="sm" disabled={page >= totalPages} onClick={() => onPage(page + 1)} aria-label="Next page">
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  </div>
);

export const Tabs = <T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) => (
  <div className="mb-5 flex gap-1 overflow-x-auto border-b border-line" role="tablist">
    {tabs.map((t) => (
      <button
        key={t.id}
        role="tab"
        aria-selected={value === t.id}
        onClick={() => onChange(t.id)}
        className={cn(
          'relative whitespace-nowrap px-3.5 pb-2.5 pt-1 text-sm transition',
          value === t.id ? 'text-ink' : 'text-muted hover:text-ink',
        )}
      >
        {t.label}
        {t.count !== undefined && <span className="ml-1.5 rounded bg-white/5 px-1.5 text-[11px] text-faint">{t.count}</span>}
        {value === t.id && <span className="tab-indicator absolute inset-x-2 -bottom-px h-px" />}
      </button>
    ))}
  </div>
);
