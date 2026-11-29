import type { DatasetDto } from '@labelflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { GitCommitHorizontal } from 'lucide-react';
import { useState } from 'react';
import { useCan } from '@/components/Guard';
import { Badge, Button, EmptyState, ErrorState, Input, LoadingState, Panel, Table, Td, toast } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { fmtDateTime, fmtNumber } from '@/lib/format';
import { useVersions } from '@/lib/queries';

export const VersionsTab = ({ dataset }: { dataset: DatasetDto }) => {
  const versions = useVersions(dataset.id);
  const canCreate = useCan('dataset:update');
  const [note, setNote] = useState('');
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: () => api.post<{ version: number }>(`/datasets/${dataset.id}/versions`, { note }),
    onSuccess: (v) => {
      setNote('');
      void qc.invalidateQueries();
      toast.success(`Published v${v.version}`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Panel title="Versions" subtitle="A version freezes every item and annotation so exports can be reproduced later.">
      {canCreate && (
        <div className="mb-5 flex max-w-xl gap-2">
          <Input value={note} placeholder="Release note (optional)" onChange={(e) => setNote(e.target.value)} />
          <Button icon={<GitCommitHorizontal className="h-4 w-4" />} loading={create.isPending} onClick={() => create.mutate()}>Publish v{dataset.version + 1}</Button>
        </div>
      )}
      {versions.isLoading ? (
        <LoadingState />
      ) : versions.error ? (
        <ErrorState error={versions.error} />
      ) : !versions.data?.length ? (
        <EmptyState title="No versions yet" description="Publish a version when the dataset reaches a milestone." />
      ) : (
        <Table head={['Version', 'Note', 'Items', 'Annotations', 'Created by', 'Date']}>
          {versions.data.map((v) => (
            <tr key={v.id}>
              <Td>
                <Badge tone={v.version === dataset.version ? 'brand' : 'slate'}>v{v.version}</Badge>
              </Td>
              <Td className="text-muted">{v.note || '—'}</Td>
              <Td className="tabular-nums">{fmtNumber(v.itemCount)}</Td>
              <Td className="tabular-nums">{fmtNumber(v.annotationCount)}</Td>
              <Td className="text-muted">{v.createdBy}</Td>
              <Td className="text-muted">{fmtDateTime(v.createdAt)}</Td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
};
