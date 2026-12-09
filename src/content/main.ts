import { getSegments } from '../captions/youtube';
import { watchVideos } from './generic';
import { mountDub } from '../subtitles/dub';
import { mountOverlay } from '../subtitles/overlay';
import { syncPrefs } from '../subtitles/prefs';

let last = '';
let unmount = () => {};

async function onNavigate(afterPlay = false) {
  // watch page, or an embedded player on another site
  const embedId = location.pathname.match(/^\/embed\/([\w-]{11})/)?.[1];
  const id = new URLSearchParams(location.search).get('v') ?? embedId ?? null;
  if (id === last) return;
  last = id ?? '';
  unmount(); // never show or speak the previous video's lines
  unmount = () => {};
  if (!id) return;
  console.log('[yt-dub] video', id);
  try {
    const segs = await getSegments(id);
    if (id !== last) return; // user navigated away meanwhile
    console.log(`[yt-dub] ${segs.length} segments`, segs);
    const player = document.getElementById('movie_player');
    const video = player?.querySelector('video');
    if (!player || !video) return;
    const overlay = mountOverlay(player, video, segs);
    const stopDub = mountDub(video, segs, overlay.flash);
    unmount = () => {
      stopDub();
      overlay.unmount();
    };
  } catch (e) {
    // an embedded player loads the video's data, captions included, only once the viewer presses play
    if (embedId && afterPlay !== true && id === last) {
      const retry = () => ((last = ''), onNavigate(true));
      document.addEventListener('playing', retry, { capture: true, once: true }); // media events don't bubble
      unmount = () => document.removeEventListener('playing', retry, { capture: true });
      return;
    }
    console.warn('[yt-dub]', e);
    if (id === last) notice(e instanceof Error ? e.message : String(e)); // never fail silently
  }
}

/** Shows `msg` on the player for a moment, without subtitles. */
function notice(msg: string) {
  const player = document.getElementById('movie_player');
  const video = player?.querySelector('video');
  if (!player || !video) return;
  const o = mountOverlay(player, video, []);
  o.flash(`bỏ qua video này: ${msg}`);
  const t = setTimeout(o.unmount, 3000);
  unmount = () => (clearTimeout(t), o.unmount());
}

function start() {
  // Sandboxed frames (ads, widgets) have an opaque origin: postMessage to "null" throws, and there is nothing to dub.
  if (location.origin === 'null') return;
  syncPrefs();
  if (!/(^|\.)youtube(-nocookie)?\.com$/.test(location.hostname)) return watchVideos();
  performance.setResourceTimingBufferSize(2000); // default 250 fills fast on YouTube; we look up timedtext URLs there
  document.addEventListener('yt-navigate-finish', () => onNavigate()); // YouTube is a SPA
  onNavigate();
}

start();
