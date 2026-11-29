import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DonutChart } from '@/components/charts/DonutChart';
import { PriorityBadge, ProgressBar, StatusBadge } from '@/components/ui';
import { TextPreview } from '@/features/datasets/TextPreview';
import { fmtDuration, fmtPercent } from '@/lib/format';

describe('ui components', () => {
  it('renders readable status and priority badges', () => {
    render(
      <>
        <StatusBadge status="IN_PROGRESS" />
        <PriorityBadge priority="URGENT" />
      </>,
    );
    expect(screen.getByText('In Progress')).toBeInTheDocument();
    expect(screen.getByText('Urgent')).toBeInTheDocument();
  });

  it('clamps progress values', () => {
    render(<ProgressBar value={140} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '140');
    expect(screen.getByRole('progressbar').firstElementChild).toHaveStyle({ width: '100%' });
  });

  it('shows donut slice values and shares', () => {
    render(<DonutChart slices={[{ label: 'Approved', value: 3, color: '#22C55E' }, { label: 'Rejected', value: 1, color: '#EF4444' }]} center="4 tasks" />);
    expect(screen.getByText('4 tasks')).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getByText('25%')).toBeInTheDocument();
  });

  it('highlights annotated spans without altering the text', () => {
    const text = 'OpenAI develops AI.';
    const { container } = render(
      <TextPreview
        text={text}
        clamp={false}
        annotations={[{ id: 'a', kind: 'SPAN', classId: 'c', className: 'ORGANIZATION', color: '#22D3EE', span: { start: 0, end: 6, text: 'OpenAI' }, createdBy: 'x', updatedAt: '' }]}
      />,
    );
    expect(container.textContent).toBe(text);
    expect(screen.getByTitle('ORGANIZATION')).toHaveTextContent('OpenAI');
  });
});

describe('formatters', () => {
  it('never invents values for missing metrics', () => {
    expect(fmtPercent(null)).toBe('—');
    expect(fmtDuration(null)).toBe('—');
    expect(fmtDuration(3720)).toBe('1h 2m');
  });
});
