import { TASK_TYPE_LABELS } from '@labelflow/shared';
import { Database, FileText, Image as ImageIcon, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Can } from '@/components/Guard';
import { Badge, Button, EmptyState, ErrorState, Input, LoadingState, PageHeader, Pagination, Panel, ProgressBar, Select, Table, Td } from '@/components/ui';
import { fmtDate, fmtNumber } from '@/lib/format';
import { useDatasets, useProjects } from '@/lib/queries';
import { CreateDatasetModal } from './CreateDatasetModal';

const statusTone = { NOT_STARTED: 'slate', IN_PROGRESS: 'brand', COMPLETED: 'success' } as const;
const statusLabel = { NOT_STARTED: 'Not started', IN_PROGRESS: 'In progress', COMPLETED: 'Completed' } as const;

export const DatasetTable = ({ projectId }: { projectId?: string }) => {
  const [q, setQ] = useState('');
  const [dataType, setDataType] = useState('');
  const [sort, setSort] = useState('updatedAt');
  const [page, setPage] = useState(1);
  const ds = useDatasets({ q, dataType, projectId, sort, order: sort === 'name' ? 'asc' : 'desc', page, pageSize: 10 });
  return (
    <Panel>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <Input className="pl-9" placeholder="Search datasets" value={q} onChange={(e) => (setQ(e.target.value), setPage(1))} aria-label="Search datasets" />
        </div>
        <Select className="w-40" value={dataType} onChange={(e) => (setDataType(e.target.value), setPage(1))} aria-label="Data type">
          <option value="">All types</option>
          <option value="IMAGE">Images</option>
          <option value="TEXT">Text</option>
        </Select>
        <Select className="w-44" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by">
          <option value="updatedAt">Recently updated</option>
          <option value="createdAt">Newest</option>
          <option value="name">Name</option>
        </Select>
      </div>
      {ds.isLoading ? (
        <LoadingState />
      ) : ds.error ? (
        <ErrorState error={ds.error} onRetry={() => ds.refetch()} />
      ) : !ds.data?.data.length ? (
        <EmptyState icon={<Database className="h-5 w-5" />} title="No datasets found" description="Create a dataset and upload images or text to get started." />
      ) : (
        <>
          <Table head={['Dataset', 'Type', 'Project', 'Items', 'Progress', 'Status', 'Version', 'Updated']}>
            {ds.data.data.map((d) => {
              const pct = d.itemCount ? (d.approvedCount / d.itemCount) * 100 : 0;
              return (
                <tr key={d.id} className="hover:bg-white/[0.02]">
                  <Td>
                    <Link to={`/datasets/${d.id}`} className="flex items-center gap-2.5 font-medium hover:text-brand">
                      {d.dataType === 'IMAGE' ? <ImageIcon className="h-4 w-4 text-accent" /> : <FileText className="h-4 w-4 text-secondary" />}
                      {d.name}
                    </Link>
                    <p className="ml-6 text-[11px] text-faint">Owner {d.owner.name}</p>
                  </Td>
                  <Td className="text-muted">{TASK_TYPE_LABELS[d.taskType]}</Td>
                  <Td className="text-muted">{d.projectName}</Td>
                  <Td className="tabular-nums">{fmtNumber(d.itemCount)}</Td>
                  <Td className="w-40">
                    <ProgressBar value={pct} />
                    <p className="mt-1 text-[11px] text-faint">
                      {d.approvedCount} approved · {d.annotatedCount} annotated
                    </p>
                  </Td>
                  <Td>
                    <Badge tone={statusTone[d.annotationStatus]}>{statusLabel[d.annotationStatus]}</Badge>
                  </Td>
                  <Td className="text-muted">{d.version ? `v${d.version}` : '—'}</Td>
                  <Td className="whitespace-nowrap text-muted">{fmtDate(d.updatedAt)}</Td>
                </tr>
              );
            })}
          </Table>
          <Pagination page={ds.data.meta.page} totalPages={ds.data.meta.totalPages} total={ds.data.meta.total} onPage={setPage} />
        </>
      )}
    </Panel>
  );
};

export const DatasetsPage = () => {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <PageHeader
        title="Datasets"
        description="Images and text collections with their classes, items, versions and exports."
        actions={
          <Can permission="dataset:create">
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>New dataset</Button>
          </Can>
        }
      />
      <DatasetTable />
      <CreateDatasetModal open={open} onClose={() => setOpen(false)} />
    </div>
  );
};
