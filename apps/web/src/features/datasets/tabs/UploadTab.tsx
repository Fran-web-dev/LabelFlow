import type { DatasetDto } from '@labelflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileUp, UploadCloud, X, XCircle } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button, InlineError, Panel, toast } from '@/components/ui';
import { api, HttpError } from '@/lib/api';
import { cn } from '@/lib/cn';
import { fmtBytes } from '@/lib/format';

interface UploadResult {
  created: number;
  files: { fileName: string; status: 'accepted' | 'rejected'; records?: number; reason?: string }[];
}

const ACCEPT = { IMAGE: '.jpg,.jpeg,.png,.webp', TEXT: '.txt,.csv,.json,.jsonl' } as const;
const BATCH = 25;

export const UploadTab = ({ dataset }: { dataset: DatasetDto }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);
  const [results, setResults] = useState<UploadResult['files']>([]);
  const [progress, setProgress] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const exts = ACCEPT[dataset.dataType].split(',');

  const add = (list: FileList | null) => {
    if (!list) return;
    const next = [...files];
    for (const f of Array.from(list)) if (!next.some((x) => x.name === f.name && x.size === f.size)) next.push(f);
    setFiles(next);
  };

  const upload = useMutation({
    mutationFn: async () => {
      const all: UploadResult['files'] = [];
      let created = 0;
      for (let i = 0; i < files.length; i += BATCH) {
        const form = new FormData();
        for (const f of files.slice(i, i + BATCH)) form.append('files', f);
        try {
          const r = await api.upload<UploadResult>(`/datasets/${dataset.id}/upload`, form);
          all.push(...r.files);
          created += r.created;
        } catch (e) {
          if (e instanceof HttpError && e.status === 422) {
            const body = e.details as UploadResult | undefined;
            all.push(...(body?.files ?? files.slice(i, i + BATCH).map((f) => ({ fileName: f.name, status: 'rejected' as const, reason: e.message }))));
          } else throw e;
        }
        setProgress(Math.min(100, Math.round(((i + BATCH) / files.length) * 100)));
      }
      return { created, files: all };
    },
    onSuccess: (r) => {
      setResults(r.files);
      setFiles([]);
      setProgress(0);
      void qc.invalidateQueries();
      if (r.created) toast.success(`Added ${r.created} item(s)`);
      else toast.error('No files were accepted');
    },
    onError: () => setProgress(0),
  });

  return (
    <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
      <Panel title="Upload files" subtitle={dataset.dataType === 'IMAGE' ? 'JPG, JPEG, PNG or WEBP. Content is verified, not just the extension.' : 'TXT is one item. CSV uses a text column. JSON and JSONL accept text examples or conversations with messages; each record stays together as one item.'}>
        <div
          onDragOver={(e) => (e.preventDefault(), setDrag(true))}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            add(e.dataTransfer.files);
          }}
          onClick={() => input.current?.click()}
          className={cn('flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 py-12 text-center transition', drag ? 'border-brand bg-brand/5' : 'border-line-strong hover:border-brand/50')}
        >
          <UploadCloud className="h-9 w-9 text-brand" />
          <p className="mt-3 text-sm">Drop files here or click to browse</p>
          <p className="mt-1 text-xs text-faint">{exts.join(' ')}</p>
          <input ref={input} type="file" multiple accept={ACCEPT[dataset.dataType]} className="hidden" onChange={(e) => (add(e.target.files), (e.target.value = ''))} data-testid="file-input" />
        </div>
        {dataset.dataType === 'TEXT' && (
          <p className="mt-3 text-xs leading-5 text-faint">
            Conversation JSON example:{' '}
            <code className="break-all text-muted">{'{"messages":[{"role":"user","content":"Hi"},{"role":"assistant","content":"Hello"}]}'}</code>
          </p>
        )}
        {files.length > 0 && (
          <div className="mt-4">
            <ul className="max-h-60 divide-y divide-line/70 overflow-y-auto">
              {files.map((f) => (
                <li key={f.name + f.size} className="flex items-center justify-between py-2 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <FileUp className="h-4 w-4 shrink-0 text-faint" />
                    <span className="truncate">{f.name}</span>
                    <span className="text-xs text-faint">{fmtBytes(f.size)}</span>
                  </span>
                  <button onClick={() => setFiles(files.filter((x) => x !== f))} aria-label={`Remove ${f.name}`} className="text-faint hover:text-danger">
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-center justify-between">
              <span className="text-xs text-muted">{upload.isPending ? `Uploading… ${progress}%` : `${files.length} file(s) ready`}</span>
              <Button loading={upload.isPending} onClick={() => upload.mutate()}>Upload</Button>
            </div>
          </div>
        )}
        <div className="mt-3">
          <InlineError error={upload.error} />
        </div>
      </Panel>
      <Panel title="Last upload">
        {results.length === 0 ? (
          <p className="text-sm text-muted">Results of your uploads appear here, including why a file was rejected.</p>
        ) : (
          <ul className="space-y-2">
            {results.map((r, i) => (
              <li key={`${r.fileName}-${i}`} className="flex items-start gap-2 text-sm">
                {r.status === 'accepted' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />}
                <div className="min-w-0">
                  <p className="truncate">{r.fileName}</p>
                  <p className="text-xs text-faint">{r.status === 'accepted' ? `${r.records ?? 1} item(s) created` : r.reason}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
};
