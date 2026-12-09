import type { Settings } from '../shared/settings';

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function dataUrl(bytes: Uint8Array, type: string) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${type};base64,${btoa(bin)}`;
}

/** Google Translate's voice: free, unofficial, ≤200 chars per request (the page splits text into parts). */
export async function gtranslate(parts: string[]) {
  const chunks: Uint8Array[] = [];
  for (const p of parts) {
    const r = await fetch(`https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=${encodeURIComponent(p)}`, { credentials: 'omit' });
    if (!r.ok) throw new Error(`Google Dịch HTTP ${r.status}`);
    chunks.push(new Uint8Array(await r.arrayBuffer()));
  }
  const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0)); // mp3 frames concatenate cleanly
  chunks.reduce((off, c) => (all.set(c, off), off + c.length), 0);
  return dataUrl(all, 'audio/mpeg');
}

/** Region and voice end up in a URL / SSML: allow only what Azure names look like. */
export const azureHost = (region: string) => {
  if (!/^[a-z0-9]+$/.test(region)) throw new Error('vùng Azure không hợp lệ');
  return `https://${region}.tts.speech.microsoft.com`;
};

export async function azure(s: Settings, text: string) {
  if (!s.azureKey) throw new Error('chưa nhập key');
  if (!/^[\w-]+$/.test(s.azureVoice)) throw new Error('tên giọng không hợp lệ');
  const r = await fetch(`${azureHost(s.azureRegion)}/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': s.azureKey,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
    },
    body: `<speak version='1.0' xml:lang='vi-VN'><voice name='${s.azureVoice}'>${xml(text)}</voice></speak>`,
  });
  if (!r.ok) throw new Error(r.status === 401 ? 'key hoặc vùng sai' : r.status === 429 ? 'hết lượt miễn phí' : `HTTP ${r.status}`);
  return dataUrl(new Uint8Array(await r.arrayBuffer()), 'audio/mpeg');
}

export async function gcloud(s: Settings, text: string) {
  if (!s.gcloudKey) throw new Error('chưa nhập key');
  const r = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': s.gcloudKey },
    body: JSON.stringify({ input: { text }, voice: { languageCode: 'vi-VN', name: s.gcloudVoice }, audioConfig: { audioEncoding: 'MP3' } }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message ?? `HTTP ${r.status}`);
  return `data:audio/mpeg;base64,${j.audioContent}`;
}

let creating: Promise<void> | null = null;

/** Piper runs (WASM, offline) in the offscreen document: a service worker can't host it. */
export async function piper(voice: string, text: string) {
  if (!(await chrome.offscreen.hasDocument())) {
    creating ??= chrome.offscreen
      .createDocument({ url: 'offscreen.html', reasons: [chrome.offscreen.Reason.WORKERS], justification: 'Giọng đọc Piper chạy offline bằng WASM' })
      .finally(() => (creating = null));
    await creating;
  }
  const res = await chrome.runtime.sendMessage({ target: 'offscreen', voice, text });
  if (!res?.url) throw new Error(res?.error ?? 'Piper không trả về âm thanh');
  return res.url as string;
}
