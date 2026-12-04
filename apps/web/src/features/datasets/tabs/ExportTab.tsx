import { EXPORT_FORMATS, type DatasetDto, type ExportDto, type ExportFormat } from '@labelflow/shared';
import { useMutation } from '@tanstack/react-query';
import { Download, FileJson } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, EmptyState, Field, InlineError, LoadingState, Panel, Select, Table, Td, toast } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { fmtBytes, fmtDateTime } from '@/lib/format';
import { useExports, useVersions } from '@/lib/queries';

const download = async (e: ExportDto, datasetName: string) => {
  try {
    const blob = await api.blob(`/exports/${e.id}/download`);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const extension = e.options.trainingPackage ? 'zip' : e.format.toLowerCase();
    a.download = `${datasetName.replace(/[^\w-]+/g, '_')}-${e.id.slice(0, 8)}.${extension}`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    toast.error(errorMessage(err));
  }
};

export const ExportTab = ({ dataset }: { dataset: DatasetDto }) => {
  const [format, setFormat] = useState<ExportFormat>('JSONL');
  const [approvedOnly, setApprovedOnly] = useState(true);
  const [classIds, setClassIds] = useState<string[]>([]);
  const [version, setVersion] = useState('');
  const availableFormats = EXPORT_FORMATS.filter((f) => !['YOLO', 'PYTORCH'].includes(f) || (dataset.dataType === 'IMAGE' && dataset.taskType === 'OBJECT_DETECTION'));
  const versions = useVersions(dataset.id);
  const history = useExports(dataset.id);
  const run = useMutation({
    mutationFn: () =>
      api.post<ExportDto>(`/datasets/${dataset.id}/export`, {
        format: format === 'ZIP' || format === 'YOLO' || format === 'PYTORCH' ? 'JSON' : format,
        trainingPackage: format === 'ZIP' || format === 'YOLO' || format === 'PYTORCH',
        trainingFormat: format === 'YOLO' ? 'YOLO' : format === 'PYTORCH' ? 'PYTORCH' : 'LABELFLOW',
        approvedOnly,
        classIds: classIds.length ? classIds : undefined,
        version: version ? Number(version) : undefined,
      }),
    onSuccess: async (e) => {
      await history.refetch();
      toast.success(`Exported ${e.itemCount} item(s)`);
      await download(e, dataset.name);
    },
  });
  const toggle = (id: string) => setClassIds((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_1.3fr]">
      <Panel title="New export" subtitle="Bounding boxes are exported as normalized [x, y, width, height].">
        <div className="space-y-4">
          <div>
            <span className="label">Format</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {availableFormats.map((f) => (
                <button key={f} onClick={() => { setFormat(f); if (f === 'ZIP' || f === 'YOLO' || f === 'PYTORCH') setApprovedOnly(true); }} className={cn('rounded-lg border px-3 py-2 text-sm transition', format === f ? 'border-brand bg-brand/10 text-ink' : 'border-line text-muted hover:border-line-strong')}>
                  {f === 'ZIP' ? 'LabelFlow ZIP' : f === 'YOLO' ? 'YOLO' : f === 'PYTORCH' ? 'PyTorch COCO' : f}
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={approvedOnly} disabled={format === 'ZIP' || format === 'YOLO' || format === 'PYTORCH'} onChange={(e) => setApprovedOnly(e.target.checked)} className="accent-sky-400" />
            Only approved items
          </label>
          {format === 'ZIP' && <p className="text-xs leading-5 text-muted">Includes approved annotations, original images, class IDs, and a manifest. Bounding boxes use normalized x, y, width, height coordinates.</p>}
          {format === 'YOLO' && <p className="text-xs leading-5 text-muted">Downloads a YOLO detection dataset with data.yaml, images and normalized box labels, split into train and validation folders. Only approved items are included.</p>}
          {format === 'PYTORCH' && <p className="text-xs leading-5 text-muted">Downloads approved images and COCO JSON annotations split into train and validation folders, ready for a TorchVision Dataset loader.</p>}
          <Field label="Version" htmlFor="x-version">
            <Select id="x-version" value={version} onChange={(e) => setVersion(e.target.value)}>
              <option value="">Current data (live)</option>
              {versions.data?.map((v) => (
                <option key={v.id} value={v.version}>v{v.version}{v.note ? ` — ${v.note}` : ''}</option>
              ))}
            </Select>
          </Field>
          <div>
            <span className="label">Classes {classIds.length ? `(${classIds.length})` : '(all)'}</span>
            <div className="flex flex-wrap gap-2">
              {dataset.classes.map((c) => (
                <button
                  key={c.id}
                  onClick={() => toggle(c.id)}
                  className={cn('chip border px-2 py-1 text-xs', classIds.includes(c.id) ? 'border-transparent text-slate-900' : 'border-line text-muted')}
                  style={classIds.includes(c.id) ? { background: c.color } : undefined}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>
          <InlineError error={run.error} />
          <Button icon={<FileJson className="h-4 w-4" />} loading={run.isPending} onClick={() => run.mutate()}>
            {format === 'YOLO' ? 'Export YOLO dataset' : format === 'PYTORCH' ? 'Export PyTorch dataset' : format === 'ZIP' ? 'Export training package' : `Export ${format}`}
          </Button>
        </div>
      </Panel>
      <Panel title="Export history">
        {history.isLoading ? (
          <LoadingState />
        ) : !history.data?.length ? (
          <EmptyState title="No exports yet" />
        ) : (
          <Table head={['Format', 'Scope', 'Items', 'Size', 'Created', '']}>
            {history.data.map((e) => (
              <tr key={e.id}>
                <Td><Badge tone="brand">{e.options.trainingPackage ? (e.options.trainingFormat === 'YOLO' ? 'YOLO ZIP' : e.options.trainingFormat === 'PYTORCH' ? 'PyTorch COCO' : 'LabelFlow ZIP') : e.format}</Badge></Td>
                <Td className="text-xs text-muted">
                  {e.options.approvedOnly ? 'Approved' : 'All'}
                  {e.options.version ? ` · v${e.options.version}` : ' · live'}
                  {e.options.classIds?.length ? ` · ${e.options.classIds.length} classes` : ''}
                </Td>
                <Td className="tabular-nums">{e.itemCount}</Td>
                <Td className="text-muted">{fmtBytes(e.sizeBytes)}</Td>
                <Td className="text-xs text-muted">{fmtDateTime(e.createdAt)}<br />{e.createdBy}</Td>
                <Td>
                  <Button size="sm" variant="ghost" onClick={() => download(e, dataset.name)} aria-label="Download export">
                    <Download className="h-4 w-4" />
                  </Button>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
};
