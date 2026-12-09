// Isolated-world relay: the MAIN-world script has no chrome.* APIs, the service worker has no page.
if (location.origin !== 'null') {
// sandboxed frames have an opaque origin: postMessage would throw, and the page script skips them too
const PREF_KEYS = { on: 'boolean', bilingual: 'boolean', top: 'boolean', dub: 'boolean', size: 'number' };
const post = (msg) => window.postMessage(msg, location.origin);
const sendPrefs = () => chrome.storage.local.get('prefs').then(({ prefs }) => post({ type: 'yt-dub-prefs', prefs: prefs ?? {} }));

window.addEventListener('message', (e) => {
  if (e.source !== window) return;
  const d = e.data;
  if (d?.type === 'yt-dub-open-options') return void chrome.runtime.sendMessage({ type: 'open-options' });
  if (d?.type === 'yt-dub-get-prefs') return void sendPrefs();
  if (d?.type === 'yt-dub-save-prefs') {
    // keep only known keys of the right type: the page is not trusted with storage
    const clean = Object.fromEntries(Object.entries(PREF_KEYS).filter(([k, t]) => typeof d.prefs?.[k] === t).map(([k]) => [k, d.prefs[k]]));
    return void chrome.storage.local.get('prefs').then(({ prefs }) => chrome.storage.local.set({ prefs: { ...prefs, ...clean } }));
  }
  // tts / translate requests; the service worker validates the payload
  if (d?.type !== 'yt-dub-rpc' || typeof d.payload !== 'object') return;
  chrome.runtime.sendMessage(d.payload, (res) => {
    post({ type: 'yt-dub-rpc-res', id: d.id, res: res ?? { error: chrome.runtime.lastError?.message ?? 'no response' } });
  });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.settings) post({ type: 'yt-dub-settings-changed' }); // new voice: drop prefetched clips
  if (changes.prefs) sendPrefs();
});
}
