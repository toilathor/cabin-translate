import { synthesize } from '../shared/piper';

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.target !== 'offscreen') return;
  synthesize(msg.voice, msg.text)
    .then(toDataUrl)
    .then((url) => reply({ url }), (e) => reply({ error: e instanceof Error ? e.message : String(e) }));
  return true;
});
