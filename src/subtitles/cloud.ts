import { rpc } from '../shared/rpc';

// The voice chosen in the settings page. public/bridge.js relays requests to the service worker (src/bg), which
// answers with an audio data URL, or with { system } when the page should use a browser voice itself.

/** Google Translate's endpoint takes at most ~200 chars per request: split on word boundaries. */
export function splitText(text: string, max = 180): string[] {
  const out: string[] = [];
  let cur = '';
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (cur && cur.length + 1 + w.length > max) out.push(cur), (cur = w);
    else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) out.push(cur);
  return out;
}

export type Clip = { url?: string; system?: string; notice?: string };

/** Audio for `text` in the voice chosen in settings; rejects if the extension doesn't answer or the voice fails. */
export async function fetchClip(text: string): Promise<Clip> {
  const { url, system, notice } = await rpc<Clip>({ tts: splitText(text) });
  if (typeof url !== 'string' && typeof system !== 'string') throw new Error('tts failed');
  return { url, system, notice };
}
