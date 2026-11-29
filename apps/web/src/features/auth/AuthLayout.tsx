import type { ReactNode } from 'react';
import { Logo } from '@/components/layout/Sidebar';

export const AuthLayout = ({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) => (
  <div className="grid min-h-full lg:grid-cols-[1.1fr_1fr]">
    <div className="relative hidden overflow-hidden border-r border-line bg-base lg:flex lg:flex-col lg:justify-between lg:p-12">
      <Logo />
      <div className="relative z-10 max-w-md">
        <p className="text-3xl font-semibold leading-tight tracking-tight">Turn raw data into training-ready datasets.</p>
        <p className="mt-4 text-muted">Organize datasets, annotate images and text, review every label and export clean JSON, JSONL or CSV.</p>
        <ol className="mt-8 flex flex-wrap items-center gap-2 text-xs text-muted">
          {['Raw data', 'Dataset', 'Annotation', 'Review', 'Validation', 'Export'].map((s, i) => (
            <li key={s} className="flex items-center gap-2">
              <span className="rounded-md border border-line bg-surface/70 px-2 py-1">{s}</span>
              {i < 5 && <span className="text-brand">→</span>}
            </li>
          ))}
        </ol>
      </div>
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-brand/10 blur-3xl" />
      <p className="text-xs text-faint">© LabelFlow</p>
    </div>
    <div className="flex items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 lg:hidden">
          <Logo />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
        <div className="mt-8">{children}</div>
      </div>
    </div>
  </div>
);
