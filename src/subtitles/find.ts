import type { Segment } from '../shared/types';

/** Segment showing at time t (segments sorted by start, non-overlapping), via binary search. */
export function findSegment(segs: Segment[], t: number): Segment | undefined {
  let lo = 0;
  let hi = segs.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (segs[mid].start <= t) lo = mid + 1;
    else hi = mid - 1;
  }
  const s = segs[hi]; // last segment starting at or before t
  return s && t < s.end ? s : undefined;
}
