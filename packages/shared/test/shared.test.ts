import { describe, expect, it } from 'vitest';
import { annotationInputSchema, bboxSchema, boxFromPoints, can, segmentText, spanSchema } from '../src';

describe('bbox', () => {
  it('normalizes boxes drawn in any direction', () => {
    expect(boxFromPoints(0.6, 0.8, 0.2, 0.3)).toEqual({ x: 0.2, y: 0.3, width: 0.4, height: 0.5 });
  });
  it('clamps boxes into the image', () => {
    expect(boxFromPoints(-0.2, 0.5, 0.5, 1.4)).toEqual({ x: 0, y: 0.5, width: 0.5, height: 0.5 });
  });
  it('rejects boxes outside the unit square', () => {
    expect(bboxSchema.safeParse({ x: 0.8, y: 0.1, width: 0.5, height: 0.2 }).success).toBe(false);
    expect(bboxSchema.safeParse({ x: 0.1, y: 0.1, width: 0, height: 0.2 }).success).toBe(false);
  });
});

describe('span', () => {
  it('requires text to match offsets', () => {
    expect(spanSchema.safeParse({ start: 0, end: 6, text: 'OpenAI' }).success).toBe(true);
    expect(spanSchema.safeParse({ start: 0, end: 5, text: 'OpenAI' }).success).toBe(false);
  });
  it('segments overlapping spans', () => {
    const text = 'OpenAI develops artificial intelligence technologies.';
    const segs = segmentText(text, [
      { id: 'a', start: 0, end: 6 },
      { id: 'b', start: 16, end: 39 },
    ]);
    expect(segs.map((s) => s.text).join('')).toBe(text);
    expect(segs.find((s) => s.text === 'OpenAI')?.spanIds).toEqual(['a']);
    expect(segs.find((s) => s.text === 'artificial intelligence')?.spanIds).toEqual(['b']);
  });
});

describe('permissions and inputs', () => {
  it('enforces roles', () => {
    expect(can('ANNOTATOR', 'dataset:create')).toBe(false);
    expect(can('PROJECT_MANAGER', 'task:assign')).toBe(true);
    expect(can(null, 'members:read')).toBe(false);
  });
  it('discriminates annotation kinds', () => {
    const r = annotationInputSchema.safeParse({ kind: 'CLASSIFICATION', classId: '4f8e0c2a-7b9a-4d8e-9f1a-2b3c4d5e6f70' });
    expect(r.success).toBe(true);
  });
});
