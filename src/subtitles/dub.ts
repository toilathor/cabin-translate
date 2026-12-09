import type { Segment } from '../shared/types';
import { type Clip, fetchClip } from './cloud';
import { findSegment } from './find';
import { prefs } from './prefs';

const DUCK = 0.15; // original audio level while the dub speaks
const MAX_RATE = 1.8; // faster than this is hard to follow
const MIN_LEFT = 0.8; // s: after a seek, skip a line with less time than this left

/** Seconds of video the line at index i may use: until the next spoken line starts (gaps are free time). */
export function availableTime(segs: Segment[], i: number): number {
  const next = segs.slice(i + 1).find((s) => s.textVi);
  return Math.max(segs[i].end, next ? next.start : segs[i].end + 1) - segs[i].start;
}

/** Speech rate that fits `chars` into `seconds` of video at `playbackRate`, given the voice speaks `cps` chars/s at rate 1. */
export function speechRate(chars: number, cps: number, seconds: number, playbackRate: number): number {
  const needed = chars / cps / (seconds / playbackRate);
  return Math.min(MAX_RATE, Math.max(1, needed));
}

export function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const vi = voices.filter((v) => /^vi/i.test(v.lang));
  return vi.find((v) => v.default) ?? vi.find((v) => /nâng cao|enhanced|premium/i.test(v.name)) ?? vi[0];
}

/** Same line? Segments are rebuilt as a page's player loads more cues, so compare by start time, not identity. */
const same = (a?: Segment | null, b?: Segment | null) => a?.start === b?.start && !!a === !!b;

/** Reads each line's Vietnamese aloud in the voice chosen in the settings page (the system voice as fallback) when the video reaches it, ducking the original audio meanwhile. */
export function mountDub(video: HTMLVideoElement, segs: Segment[], flash: (msg: string) => void): () => void {
  const synth = speechSynthesis;
  let voice = pickVoice(synth.getVoices());
  const onVoices = () => (voice ??= pickVoice(synth.getVoices()));
  synth.addEventListener('voiceschanged', onVoices);

  let cps = 14; // measured ≈14.4 for macOS "Linh"; refined from each finished line
  let current: Segment | undefined | null = null; // null = not yet seen
  let speaking: SpeechSynthesisUtterance | null = null;
  let baseVolume: number | null = null; // set while ducked
  let releaseTimer = 0;
  let warned = false;
  let audio: HTMLAudioElement | null = null; // clip playing now
  let localName = ''; // browser voice chosen in settings
  const notices = new Set<string>();
  const clips = new Map<string, Promise<Clip | null>>(); // Vietnamese text -> audio, fetched ahead
  const clip = (seg: Segment) => {
    let p = clips.get(seg.textVi!);
    if (!p) clips.set(seg.textVi!, (p = fetchClip(seg.textVi!).catch(() => null)));
    return p;
  };
  // segs may have been rebuilt since `seg` was found
  const timeFor = (seg: Segment) => availableTime(segs, Math.max(0, segs.findIndex((s) => s.start === seg.start)));
  const onSettings = (e: MessageEvent) => e.source === window && e.data?.type === 'yt-dub-settings-changed' && clips.clear();
  window.addEventListener('message', onSettings);

  const restore = () => {
    clearTimeout(releaseTimer);
    if (baseVolume !== null) video.volume = baseVolume;
    baseVolume = null;
  };
  const duck = () => {
    clearTimeout(releaseTimer);
    if (baseVolume === null) {
      baseVolume = video.volume;
      video.volume = baseVolume * DUCK;
    }
  };
  const stop = () => {
    audio?.pause();
    audio = null;
    speaking = null;
    synth.cancel();
    restore();
  };

  /** On macOS a voice sometimes wedges (every line ends instantly, silent); another voice recovers it. */
  function switchVoice() {
    const others = synth.getVoices().filter((v) => /^vi/i.test(v.lang) && v.name !== voice?.name);
    if (!others.length) return false;
    voice = others[0];
    flash(`đổi giọng sang ${voice.name}`);
    return true;
  }

  /**
   * Chrome on macOS sometimes drops an utterance without any event (often when speak() follows cancel()
   * of a line still playing). Retry once, then once more with another voice.
   */
  function retry(seg: Segment, attempt: number) {
    if (!same(seg, current) || video.paused || attempt > 2) return;
    if (!navigator.userActivation?.hasBeenActive) {
      // Chrome refuses speech until the page has had a click
      if (!warned) (warned = true), flash('bấm vào video một lần để bật lồng tiếng');
      return;
    }
    if (attempt === 2 && !switchVoice()) return;
    speakLocal(seg, attempt);
  }

  async function speak(seg: Segment) {
    const i = segs.findIndex((s) => s.start === seg.start);
    for (const s of segs.slice(i + 1).filter((s) => s.textVi).slice(0, 3)) clip(s); // prefetch
    const c = await clip(seg);
    if (!same(seg, current) || video.paused || !prefs.dub) return; // moved on while fetching
    const notice = c ? c.notice : 'không lấy được giọng đọc, dùng giọng máy';
    if (notice && !notices.has(notice)) notices.add(notice), flash(notice);
    if (!c?.url) {
      localName = c?.system ?? '';
      return speakLocal(seg);
    }
    const url = c.url;
    audio?.pause(); // never overlap two lines; stay ducked in between
    if (speaking) (speaking = null), synth.cancel();
    const a = (audio = new Audio(url));
    a.onloadedmetadata = () => {
      if (audio !== a) return;
      const left = timeFor(seg) - (video.currentTime - seg.start);
      if (left < MIN_LEFT) return;
      a.playbackRate = speechRate(a.duration, 1, left, video.playbackRate); // duration = seconds at rate 1
      a.play().catch(() => {
        if (!warned) (warned = true), flash('bấm vào video một lần để bật lồng tiếng');
      });
    };
    a.onplaying = duck;
    a.onended = () => {
      if (audio !== a) return;
      audio = null;
      releaseTimer = window.setTimeout(restore, 400); // keep ducked across back-to-back lines
    };
  }

  function speakLocal(seg: Segment, attempt = 0) {
    audio?.pause();
    audio = null;
    if (attempt === 0) voice = synth.getVoices().find((v) => v.name === localName) ?? pickVoice(synth.getVoices()) ?? voice;
    const left = timeFor(seg) - (video.currentTime - seg.start);
    if (left < MIN_LEFT) return;
    if (!voice) {
      if (!warned) (warned = true), flash('máy không có giọng đọc tiếng Việt');
      return;
    }
    const text = seg.textVi!;
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = speechRate(text.length, cps, left, video.playbackRate);
    let startedAt = 0;
    const watchdog = window.setTimeout(() => {
      if (speaking !== u || startedAt) return;
      speaking = null;
      synth.cancel();
      retry(seg, attempt + 1);
    }, 800);
    u.onstart = () => {
      startedAt = performance.now();
      clearTimeout(watchdog);
      duck();
      // 'end' is often never fired, so also restore the original audio after the expected duration
      releaseTimer = window.setTimeout(restore, (text.length / (cps * u.rate)) * 1000 + 600);
    };
    u.onend = () => {
      if (speaking !== u) return; // cancelled by a newer line, a seek or a pause
      speaking = null;
      clearTimeout(watchdog);
      if (!startedAt) return retry(seg, attempt + 1);
      const sec = (performance.now() - startedAt) / 1000;
      if (sec > 0.5) cps = cps * 0.8 + (text.length / (sec * u.rate)) * 0.2;
      clearTimeout(releaseTimer);
      releaseTimer = window.setTimeout(restore, 400); // keep ducked across back-to-back lines
    };
    const busy = synth.speaking || synth.pending;
    speaking = u;
    if (!busy) return synth.speak(u);
    synth.cancel(); // never overlap two lines
    setTimeout(() => speaking === u && synth.speak(u), 60); // speak() right after cancel() gets dropped
  }

  let raf = 0;
  let untranslated = false; // reached the current line before its translation
  const tick = () => {
    if (!prefs.dub) {
      if (speaking || audio) stop();
      current = null;
    } else {
      const seg = findSegment(segs, video.currentTime);
      if (current === null && !segs.length) current = undefined; // other sites: cues not loaded yet, so we are not mid-line
      if (!same(seg, current)) {
        // the very first frame after mounting only records where we are, unless playback is at a line's start
        const first = current === null;
        current = seg;
        untranslated = !!seg && !seg.textVi && !first;
        if (seg?.textVi && (!first || video.currentTime - seg.start < MIN_LEFT)) speak(seg);
      } else if (untranslated && seg?.textVi) {
        untranslated = false; // its translation just arrived (other sites translate as they play)
        speak(seg);
      }
    }
    raf = video.paused ? 0 : requestAnimationFrame(tick);
  };
  const onPlay = () => raf || tick();
  const onPause = () => stop(); // speechSynthesis.pause() is unreliable in Chrome
  const onSeeked = () => {
    stop();
    current = undefined; // speak the line we landed in, if enough of it is left
  };
  video.addEventListener('play', onPlay);
  video.addEventListener('pause', onPause);
  video.addEventListener('seeked', onSeeked);
  if (!video.paused) onPlay();

  return () => {
    cancelAnimationFrame(raf);
    video.removeEventListener('play', onPlay);
    video.removeEventListener('pause', onPause);
    video.removeEventListener('seeked', onSeeked);
    synth.removeEventListener('voiceschanged', onVoices);
    window.removeEventListener('message', onSettings);
    stop();
  };
}
