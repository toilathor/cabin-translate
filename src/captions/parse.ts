import type { Segment } from '../shared/types';

export type CaptionTrack = { baseUrl: string; languageCode: string; kind?: string };

type Json3 = { events?: { tStartMs: number; dDurationMs?: number; segs?: { utf8: string }[] }[] };

const base = (code?: string | null) => code?.split('-')[0];

/**
 * The track to translate (YouTube translates any language to Vietnamese). Creator captions beat auto-generated
 * ("asr") ones; English first, then the spoken language (`spoken`, else the auto captions' language).
 */
export function pickTrack(tracks: CaptionTrack[], spoken: string | null = null): CaptionTrack | null {
  const lang = base(spoken) ?? base(tracks.find((t) => t.kind === 'asr')?.languageCode);
  const manual = tracks.filter((t) => t.kind !== 'asr');
  const auto = tracks.filter((t) => t.kind === 'asr');
  const of = (list: CaptionTrack[], l?: string) => list.find((t) => base(t.languageCode) === l);
  return of(manual, 'en') ?? of(manual, lang) ?? of(auto, lang) ?? of(auto, 'en') ?? manual[0] ?? auto[0] ?? null;
}

const eventText = (e: { segs?: { utf8: string }[] }) => (e.segs ?? []).map((s) => s.utf8).join('').replace(/\s+/g, ' ').trim();

/**
 * English track → segments; `vi` (the same track fetched with tlang=vi) is matched by start time.
 * The translation sometimes moves a sentence's words into the previous line, leaving textVi "".
 */
export function parseJson3(en: Json3, vi?: Json3): Segment[] {
  const viAt = new Map((vi?.events ?? []).map((e) => [e.tStartMs, eventText(e)]));
  const out: Segment[] = [];
  for (const e of en.events ?? []) {
    const text = eventText(e);
    if (!text) continue;
    const start = e.tStartMs / 1000;
    const prev = out.at(-1);
    if (prev && prev.end > start) prev.end = start; // auto captions overlap the next line
    const seg: Segment = { id: out.length, start, end: start + (e.dDurationMs ?? 0) / 1000, textEn: text };
    if (vi) seg.textVi = viAt.get(e.tStartMs) ?? '';
    out.push(seg);
  }
  return out;
}

const join = (a: string, b: string) => [a, b].filter(Boolean).join(' ');

/** Fold segments shorter than minDur into the next one when they are (almost) contiguous. */
export function mergeShort(segs: Segment[], minDur = 1.5, maxGap = 0.5): Segment[] {
  const out: Segment[] = [];
  for (const s of segs) {
    const prev = out.at(-1);
    if (prev && prev.end - prev.start < minDur && s.start - prev.end <= maxGap) {
      prev.end = Math.max(prev.end, s.end);
      prev.textEn = join(prev.textEn, s.textEn);
      if (prev.textVi !== undefined || s.textVi !== undefined) prev.textVi = join(prev.textVi ?? '', s.textVi ?? '');
    } else {
      out.push({ ...s, id: out.length });
    }
  }
  return out;
}

type AudioFormat = { audioTrack?: { id: string; audioIsDefault?: boolean; isAutoDubbed?: boolean } };

/** Language of the original audio ("vi.4" → "vi"), or null when the video has a single, unlabeled audio track. */
export function originalAudioLang(formats: AudioFormat[]): string | null {
  const t = formats.map((f) => f.audioTrack).find((a) => a && a.audioIsDefault && !a.isAutoDubbed);
  return t ? t.id.split('.')[0] : null;
}

/** A web page's own subtitle cues -> segments (sorted, no overlaps, short lines merged like YouTube's). */
export function cuesToSegments(cues: { start: number; end: number; text: string }[]): Segment[] {
  const out: Segment[] = [];
  for (const c of [...cues].sort((a, b) => a.start - b.start)) {
    const text = c.text.replace(/\s+/g, ' ').trim();
    if (!text || text === out.at(-1)?.textEn) continue; // some players repeat a cue across segments
    const prev = out.at(-1);
    if (prev && prev.end > c.start) prev.end = c.start;
    out.push({ id: out.length, start: c.start, end: c.end, textEn: text });
  }
  return mergeShort(out);
}
