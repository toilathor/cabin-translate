// Page (MAIN world) -> public/bridge.js -> service worker. The page has no chrome.* APIs.
let seq = 0;

/** Sends `payload` to the service worker; resolves with its reply, rejects on { error } or timeout. */
export function rpc<T = Record<string, unknown>>(payload: object, timeout = 15000): Promise<T> {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      window.removeEventListener('message', onMsg);
    };
    const onMsg = (e: MessageEvent) => {
      if (e.source !== window || e.data?.type !== 'yt-dub-rpc-res' || e.data.id !== id) return;
      cleanup();
      const res = e.data.res;
      if (!res || res.error) reject(new Error(res?.error ?? 'không có phản hồi từ extension'));
      else resolve(res as T);
    };
    const timer = setTimeout(() => (cleanup(), reject(new Error('extension không phản hồi'))), timeout);
    window.addEventListener('message', onMsg);
    window.postMessage({ type: 'yt-dub-rpc', id, payload }, location.origin);
  });
}
