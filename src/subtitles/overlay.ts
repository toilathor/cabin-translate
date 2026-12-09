import type { Segment } from '../shared/types';
import { findSegment } from './find';
import { onPrefsChange, prefs, savePrefs } from './prefs';

const CSS = `
#movie_player.yt-dub-on .ytp-caption-window-container { display: none !important; }
.yt-dub-box { position: absolute; left: 50%; transform: translateX(-50%); z-index: 59; max-width: 80%;
  text-align: center; pointer-events: none; font-family: system-ui, sans-serif; line-height: 1.35; }
.yt-dub-box span { display: inline-block; background: rgba(0,0,0,.75); color: #fff; padding: .1em .45em; border-radius: .2em; }
.yt-dub-box .en { font-size: .75em; color: #ddd; margin-top: .2em; }
.yt-dub-box .hint { background: rgba(30,90,200,.9); }
.yt-dub-box.float { position: fixed; z-index: 2147483647; transform: translate(-50%, -100%); }
.yt-dub-box.float.top { transform: translate(-50%, 0); }
`;

/**
 * Draws `segs` in sync with `video`; `flash` shows a short notice. With `player` (YouTube) the box lives inside it;
 * on other sites (player null) it floats over the video's on-screen rectangle, inside the fullscreen element if any.
 */
export function mountOverlay(player: HTMLElement | null, video: HTMLVideoElement, segs: Segment[]) {
  if (!document.getElementById('yt-dub-css')) {
    const style = document.createElement('style');
    style.id = 'yt-dub-css';
    style.textContent = CSS;
    (document.head ?? document.documentElement).append(style);
  }
  const box = document.createElement('div');
  box.className = 'yt-dub-box';
  box.setAttribute('aria-live', 'polite');
  if (player) player.append(box);
  else box.classList.add('float');

  let shown: string | null = null; // what is drawn; null = force redraw
  let hint = '';
  let hintTimer = 0;

  function line(text: string, cls = '') {
    const el = document.createElement('span');
    el.className = cls;
    el.textContent = text; // caption text is untrusted: never innerHTML
    return el;
  }

  /** Floating box: follow the video (scroll, resize, fullscreen). */
  function place() {
    const host = document.fullscreenElement?.contains(video) ? document.fullscreenElement : document.body;
    if (box.parentElement !== host) host.append(box); // outside the fullscreen element it would be hidden
    const r = video.getBoundingClientRect();
    box.hidden = r.width < 50 || r.bottom < 0 || r.top > innerHeight;
    box.classList.toggle('top', prefs.top);
    box.style.left = `${r.left + r.width / 2}px`;
    box.style.top = `${prefs.top ? r.top + r.height * 0.06 : r.bottom - r.height * 0.14}px`;
    box.style.fontSize = `${Math.max(12, r.height / 22) * prefs.size}px`;
  }

  function render() {
    if (player) {
      player.classList.toggle('yt-dub-on', prefs.on);
      box.style.fontSize = `${Math.max(12, player.clientHeight / 22) * prefs.size}px`;
      box.style.top = prefs.top ? '6%' : '';
      box.style.bottom = prefs.top ? '' : '14%'; // clear of the control bar
    } else place();
    const seg = prefs.on ? findSegment(segs, video.currentTime) : undefined;
    // keyed on text too: on other sites the translation can arrive while its line is showing
    const key = `${seg?.start}|${seg?.textVi}|${prefs.bilingual}`;
    if (key === shown && !hint) return;
    shown = key;
    const lines: HTMLElement[] = [];
    if (hint) lines.push(line(hint, 'hint'));
    else if (seg?.textVi) lines.push(line(seg.textVi));
    if (!hint && seg && prefs.bilingual) lines.push(line(seg.textEn, 'en'));
    box.replaceChildren(...lines.flatMap((l, i) => (i ? [document.createElement('br'), l] : [l])));
  }

  function flash(msg: string) {
    hint = `YT Dub: ${msg}`;
    clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => {
      hint = '';
      shown = null;
      render();
    }, 1500);
    render();
  }

  function onKey(e: KeyboardEvent) {
    const t = e.target as HTMLElement | null;
    if (!e.altKey || e.ctrlKey || e.metaKey || t?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName ?? '')) return;
    // e.code, because Alt changes e.key on macOS
    if (e.code === 'KeyV') (prefs.on = !prefs.on), flash(prefs.on ? 'bật phụ đề' : 'tắt phụ đề');
    else if (e.code === 'KeyB') (prefs.bilingual = !prefs.bilingual), flash(prefs.bilingual ? 'song ngữ' : 'chỉ tiếng Việt');
    else if (e.code === 'KeyS') window.postMessage({ type: 'yt-dub-open-options' }, location.origin); // voice settings
    else if (e.code === 'KeyD') (prefs.dub = !prefs.dub), flash(prefs.dub ? 'bật lồng tiếng' : 'tắt lồng tiếng');
    else if (e.code === 'KeyP') (prefs.top = !prefs.top), flash(prefs.top ? 'phụ đề ở trên' : 'phụ đề ở dưới');
    else if (e.code === 'Equal') (prefs.size = Math.min(2.5, +(prefs.size + 0.1).toFixed(1))), flash(`cỡ chữ ${prefs.size}×`);
    else if (e.code === 'Minus') (prefs.size = Math.max(0.5, +(prefs.size - 0.1).toFixed(1))), flash(`cỡ chữ ${prefs.size}×`);
    else return;
    e.preventDefault();
    e.stopPropagation();
    savePrefs();
    shown = null;
    render();
  }

  const redraw = () => {
    shown = null;
    render();
  };
  // timeupdate fires only ~4×/s (≈0.5 s late at 2× speed), so poll every frame while playing;
  // render() is a no-op until the segment changes. seeked covers jumps while paused.
  let raf = 0;
  const tick = () => {
    render();
    raf = video.paused ? 0 : requestAnimationFrame(tick);
  };
  const onPlay = () => raf || tick();
  video.addEventListener('play', onPlay);
  video.addEventListener('seeked', render);
  onPlay();
  document.addEventListener('keydown', onKey, true);
  const ro = new ResizeObserver(redraw); // fullscreen / theater mode
  ro.observe(player ?? video);
  if (!player) {
    addEventListener('scroll', redraw, { passive: true, capture: true });
    addEventListener('resize', redraw);
    document.addEventListener('fullscreenchange', redraw);
  }
  const offPrefs = onPrefsChange(redraw); // toolbar menu, other tabs

  const unmount = () => {
    cancelAnimationFrame(raf);
    video.removeEventListener('play', onPlay);
    video.removeEventListener('seeked', render);
    document.removeEventListener('keydown', onKey, true);
    ro.disconnect();
    removeEventListener('scroll', redraw, { capture: true });
    removeEventListener('resize', redraw);
    document.removeEventListener('fullscreenchange', redraw);
    offPrefs();
    clearTimeout(hintTimer);
    box.remove();
    player?.classList.remove('yt-dub-on');
  };
  return { unmount, flash };
}
