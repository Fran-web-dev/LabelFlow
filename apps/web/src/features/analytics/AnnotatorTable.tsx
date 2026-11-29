import type { AnnotatorStat } from '@labelflow/shared';
import { Avatar, EmptyState, ProgressBar, RoleBadge, Table, Td } from '@/components/ui';
import { fmtPercent } from '@/lib/format';

export const AnnotatorTable = ({ rows }: { rows: AnnotatorStat[] }) =>
  rows.length === 0 ? (
    <EmptyState title="No annotator activity yet" />
  ) : (
    <Table head={['Member', 'Annotations', 'Submitted', 'Approved', 'Rejected', 'Approval rate']}>
      {rows.map((r) => (
        <tr key={r.userId}>
          <Td>
            <div className="flex items-center gap-2.5">
              <Avatar name={r.name} size="sm" />
              <div>
                <p className="text-sm">{r.name}</p>
                <RoleBadge role={r.role} />
              </div>
            </div>
          </Td>
          <Td className="tabular-nums">{r.annotations}</Td>
          <Td className="tabular-nums">{r.submitted}</Td>
          <Td className="tabular-nums text-green-300">{r.approved}</Td>
          <Td className="tabular-nums text-red-300">{r.rejected}</Td>
          <Td className="w-36">
            <span className="text-xs tabular-nums">{fmtPercent(r.approvalRate, 0)}</span>
            <ProgressBar className="mt-1" value={r.approvalRate ?? 0} tone="success" />
          </Td>
        </tr>
      ))}
    </Table>
  );
