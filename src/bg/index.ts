import { loadSettings, PROVIDER_NAMES, type Settings } from '../shared/settings';
import { translate } from './translate';
import { azure, gcloud, gtranslate, piper } from './tts';

export type TtsReply = { url?: string; system?: string; notice?: string; error?: string };

async function speak(parts: string[], override?: Partial<Settings>): Promise<TtsReply> {
  const s = { ...(await loadSettings()), ...override };
  if (s.provider === 'system') return { system: s.systemVoice }; // the page speaks it itself
  if (s.provider === 'gtranslate') return { url: await gtranslate(parts) };
  const text = parts.join(' ');
  try {
    const url = s.provider === 'azure' ? await azure(s, text) : s.provider === 'gcloud' ? await gcloud(s, text) : await piper(s.piperVoice, text);
    return { url };
  } catch (e) {
    if (override) throw e; // the settings page's "Nghe thử" wants the real error
    const reason = e instanceof Error ? e.message : String(e);
    return { url: await gtranslate(parts), notice: `${PROVIDER_NAMES[s.provider]} lỗi (${reason}), tạm dùng Google Dịch` };
  }
}

// the page could send anything: accept only a few short strings
const validParts = (p: unknown): p is string[] =>
  Array.isArray(p) && p.length > 0 && p.length <= 10 && p.every((x) => typeof x === 'string' && x.length <= 200);

const validLines = (p: unknown): p is string[] =>
  Array.isArray(p) && p.length > 0 && p.length <= 50 && p.every((x) => typeof x === 'string' && x.length <= 1000);

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type === 'open-options') return void chrome.runtime.openOptionsPage();
  if (validLines(msg?.translate)) {
    translate(msg.translate).then((texts) => reply({ texts }), (e) => reply({ error: e instanceof Error ? e.message : String(e) }));
    return true;
  }
  if (!validParts(msg?.tts)) return;
  // only the settings page may override settings; a web page (sender.tab set) must not pick the provider or spend the user's keys with its own
  const override = sender.tab ? undefined : msg.override;
  speak(msg.tts, override).then(reply, (e) => reply({ error: e instanceof Error ? e.message : String(e) }));
  return true; // reply asynchronously
});

