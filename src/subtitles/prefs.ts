// Viewer toggles (Alt+D/V/B/P/±). Stored in chrome.storage.local via public/bridge.js so the toolbar
// menu (src/popup) and every YouTube tab share them.
export type Prefs = { on: boolean; bilingual: boolean; size: number; top: boolean; dub: boolean };
export const DEFAULT_PREFS: Prefs = { on: true, bilingual: false, size: 1, top: false, dub: true };

/** Shared, mutable: shortcuts and the toolbar menu change it; the overlay and dubber read it every frame. */
export const prefs: Prefs = { ...DEFAULT_PREFS };

const listeners = new Set<() => void>();
export const onPrefsChange = (fn: () => void) => (listeners.add(fn), () => listeners.delete(fn));

export function savePrefs() {
  window.postMessage({ type: 'yt-dub-save-prefs', prefs }, location.origin);
}

/** Follow the stored prefs: now, and whenever the menu or another tab changes them. */
export function syncPrefs() {
  window.addEventListener('message', (e) => {
    if (e.source !== window || e.data?.type !== 'yt-dub-prefs') return;
    Object.assign(prefs, e.data.prefs);
    listeners.forEach((fn) => fn());
  });
  window.postMessage({ type: 'yt-dub-get-prefs' }, location.origin);
}
