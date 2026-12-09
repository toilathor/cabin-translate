import { describe, expect, it } from 'vitest';
import { findSegment } from '../src/subtitles/find';

const segs = [
  { id: 0, start: 1, end: 3, textEn: 'a' },
  { id: 1, start: 3, end: 5, textEn: 'b' },
  { id: 2, start: 8, end: 9, textEn: 'c' },
];

describe('findSegment', () => {
  it.each([
    [0, undefined], // before first
    [1, 0], // start is inclusive
    [2.99, 0],
    [3, 1], // end is exclusive
    [6, undefined], // gap
    [8.5, 2],
    [9, undefined], // after last
  ])('t=%s → %s', (t, id) => expect(findSegment(segs, t)?.id).toBe(id));
  it('handles empty list', () => expect(findSegment([], 1)).toBeUndefined());
});
