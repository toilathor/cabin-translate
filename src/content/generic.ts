import { cuesToSegments } from '../captions/parse';
import { rpc } from '../shared/rpc';
import type { Segment } from '../shared/types';
import { mountDub } from '../subtitles/dub';
import { mountOverlay } from '../subtitles/overlay';

// Any site: dub the playing <video> from its own subtitle track (HTML5 text tracks), translated by Google Dịch.

const cueText = (c: TextTrackCue) =>
  typeof VTTCue !== 'undefined' && c instanceof VTTCue ? c.getCueAsHTML().textContent ?? '' : String((c as { text?: string }).text ?? '');

/** Subtitles in another language than Vietnamese, English first. */
function pickTrack(video: HTMLVideoElement): TextTrack | null {
  const list = [...video.textTracks].filter((t) => t.kind === 'subtitles' || t.kind === 'captions');
  return list.find((t) => t.language.startsWith('en')) ?? list.find((t) => !t.language.startsWith('vi')) ?? null;
}

function mountVideo(video: HTMLVideoElement): () => void {
  const segs: Segment[] = []; // rebuilt in place as the player loads more cues
  const vi = new Map<string, string>(); // original line -> Vietnamese
  const overlay = mountOverlay(null, video, segs);
  const stopDub = mountDub(video, segs, overlay.flash);

  let track: TextTrack | null = null;
  let trackMode: TextTrackMode = 'disabled';
  let cueCount = -1;
  let translating = false;
  let retryAt = 0;
  let warned = false;
  const startedAt = Date.now();

  async function translateMissing() {
    if (translating || Date.now() < retryAt) return;
    translating = true;
    try {
      for (;;) {
        const t = video.currentTime;
        // upcoming lines first: they are what the viewer hears next
        const rank = (s: Segment) => (s.end < t ? 1e9 + s.start : s.start);
        const todo = [...new Set([...segs].sort((a, b) => rank(a) - rank(b)).map((s) => s.textEn).filter((x) => !vi.has(x)))].slice(0, 40);
        if (!todo.length) break;
        const { texts } = await rpc<{ texts: string[] }>({ translate: todo });
        todo.forEach((x, i) => vi.set(x, texts[i] ?? ''));
        for (const s of segs) s.textVi ??= vi.get(s.textEn);
      }
    } catch (e) {
      retryAt = Date.now() + 30000;
      overlay.flash(`không dịch được phụ đề (${(e as Error).message})`);
    } finally {
      translating = false;
    }
  }

  function sync() {
    const t = pickTrack(video);
    if (t !== track) {
      if (track) track.mode = trackMode;
      track = t;
      cueCount = -1;
      if (t) {
        trackMode = t.mode;
        t.mode = 'hidden'; // loads cues, hides the site's own rendering: ours replaces it
      }
    }
    if (!track) {
      if (!warned && Date.now() - startedAt > 6000) (warned = true), overlay.flash('video này không có phụ đề nên chưa lồng tiếng được');
      return;
    }
    const cues = track.cues;
    if (!cues || cues.length === cueCount) return translateMissing();
    cueCount = cues.length;
    const next = cuesToSegments([...cues].map((c) => ({ start: c.startTime, end: c.endTime, text: cueText(c) })));
    for (const s of next) s.textVi = vi.get(s.textEn);
    segs.splice(0, segs.length, ...next);
    translateMissing();
  }

  sync();
  const timer = setInterval(sync, 1000); // HLS players add cues as they stream
  return () => {
    clearInterval(timer);
    if (track) track.mode = trackMode;
    stopDub();
    overlay.unmount();
  };
}

/** Follow whichever sizeable video the user plays. */
export function watchVideos() {
  let current: { video: HTMLVideoElement; stop: () => void } | null = null;
  const consider = (v: EventTarget | null) => {
    if (!(v instanceof HTMLVideoElement) || current?.video === v) return;
    if (v.getBoundingClientRect().width < 240 || v.muted) return; // thumbnails, muted previews, ads
    current?.stop();
    current = { video: v, stop: mountVideo(v) };
  };
  document.addEventListener('play', (e) => consider(e.target), true); // media events don't bubble; capture does
  document.addEventListener('volumechange', (e) => consider(e.target), true); // a muted preview being unmuted
  for (const v of document.querySelectorAll('video')) if (!v.paused) consider(v);
}
