import type { TtsReply } from '../bg';
import { azureHost } from '../bg/tts';
import { DEFAULTS, loadSettings, PIPER_VOICES, type Provider, saveSettings, type Settings } from '../shared/settings';
import { downloadVoice, storedVoices } from '../shared/piper-store';
import { splitText } from '../subtitles/cloud';

const SAMPLE = 'Xin chào, đây là giọng lồng tiếng tiếng Việt cho YouTube.';
const $ = <T extends Element>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;
const $$ = <T extends Element>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)];

let settings: Settings = { ...DEFAULTS };
const save = (patch: Partial<Settings>) => {
  settings = { ...settings, ...patch };
  return saveSettings(patch);
};

function setStatus(provider: Provider, text: string, kind: '' | 'ok' | 'err' | 'busy' = '') {
  const el = $<HTMLElement>(`[data-provider="${provider}"] .status`);
  el.textContent = text;
  el.className = `status ${kind}`;
}

// ---- provider list: the chosen row expands its settings ----
function showProvider(p: Provider) {
  for (const item of $$<HTMLElement>('.item')) {
    const open = item.dataset.provider === p;
    item.classList.toggle('open', open);
    $<HTMLInputElement>('input[name=provider]', item).checked = open;
    $<HTMLElement>('.detail', item).inert = !open; // keep collapsed fields out of the tab order
  }
}
for (const r of $$<HTMLInputElement>('input[name=provider]'))
  r.addEventListener('change', () => {
    showProvider(r.value as Provider);
    save({ provider: r.value as Provider });
  });

// ---- plain fields bound to a settings key ----
for (const el of $$<HTMLInputElement | HTMLSelectElement>('[data-key]')) {
  const key = el.dataset.key as keyof Settings;
  el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
    save({ [key]: el.value.trim() } as Partial<Settings>);
    if (key === 'gcloudKey') loadGcloudVoicesSoon();
  });
}
for (const btn of $$<HTMLButtonElement>('.reveal'))
  btn.addEventListener('click', () => {
    const input = btn.previousElementSibling as HTMLInputElement;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.textContent = show ? 'Ẩn' : 'Hiện';
    btn.setAttribute('aria-label', show ? 'Ẩn key' : 'Hiện key');
  });
for (const r of $$<HTMLInputElement>('input[name=azureVoice]')) r.addEventListener('change', () => save({ azureVoice: r.value }));

// ---- Google Cloud: the voice list comes from the API, which also proves the key works ----
let gcloudTimer = 0;
function loadGcloudVoicesSoon() {
  clearTimeout(gcloudTimer);
  gcloudTimer = window.setTimeout(loadGcloudVoices, 500);
}
async function loadGcloudVoices() {
  const select = $<HTMLSelectElement>('#gcloud-voices');
  if (!settings.gcloudKey) return;
  setStatus('gcloud', 'Đang kiểm tra key…', 'busy');
  try {
    const r = await fetch('https://texttospeech.googleapis.com/v1/voices?languageCode=vi-VN', { headers: { 'X-Goog-Api-Key': settings.gcloudKey } });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error?.message ?? `HTTP ${r.status}`);
    const voices: { name: string; ssmlGender: string }[] = (j.voices ?? []).sort((a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name));
    const gender = (g: string) => (g === 'MALE' ? 'nam' : g === 'FEMALE' ? 'nữ' : '');
    select.replaceChildren(...voices.map((v) => new Option(`${v.name.replace('vi-VN-', '')} · ${gender(v.ssmlGender)}`, v.name)));
    if (!voices.some((v) => v.name === settings.gcloudVoice) && voices[0]) await save({ gcloudVoice: voices[0].name });
    select.value = settings.gcloudVoice;
    setStatus('gcloud', `Key hợp lệ · ${voices.length} giọng`, 'ok');
  } catch (e) {
    setStatus('gcloud', `Key chưa dùng được: ${(e as Error).message}`, 'err');
  }
}

// ---- Piper: per-voice download state ----
async function renderPiper() {
  const have = new Set(await storedVoices().catch(() => [] as string[]));
  $('#piper-voices').replaceChildren(
    ...PIPER_VOICES.map((v) => {
      const row = document.createElement('label');
      row.className = 'voice';
      const radio = Object.assign(document.createElement('input'), { type: 'radio', name: 'piperVoice', value: v.id, checked: v.id === settings.piperVoice });
      radio.addEventListener('change', () => save({ piperVoice: v.id }));
      const text = document.createElement('span');
      text.className = 'text';
      text.append(Object.assign(document.createElement('span'), { className: 'name', textContent: v.name }), Object.assign(document.createElement('span'), { className: 'sub', textContent: v.note }));
      const end = document.createElement('span');
      if (have.has(v.id)) end.append(Object.assign(document.createElement('span'), { className: 'badge-ok', textContent: 'Đã tải' }));
      else {
        const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'btn small', textContent: 'Tải về' });
        btn.addEventListener('click', (e) => (e.preventDefault(), fetchPiper(v.id, end)));
        end.append(btn);
      }
      row.append(radio, text, end);
      return row;
    }),
  );
}
async function fetchPiper(id: string, slot: HTMLElement) {
  const bar = document.createElement('span');
  bar.className = 'progress';
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-label', 'Đang tải giọng');
  const fill = document.createElement('i');
  bar.append(fill);
  slot.replaceChildren(bar);
  try {
    await downloadVoice(id, (f) => fill.style.setProperty('--p', String(f)));
    await save({ piperVoice: id });
  } catch (e) {
    setStatus('piper', `Tải không được: ${(e as Error).message}`, 'err');
  }
  renderPiper();
}

// ---- system voices ----
function renderSystemVoices() {
  const select = $<HTMLSelectElement>('#system-voices');
  const vi = speechSynthesis.getVoices().filter((v) => /^vi/i.test(v.lang));
  select.replaceChildren(new Option('Mặc định', ''), ...vi.map((v) => new Option(v.name, v.name)));
  select.value = settings.systemVoice;
}
speechSynthesis.addEventListener('voiceschanged', renderSystemVoices);

// ---- "Nghe thử": through the same service-worker path the video uses ----
let playing: HTMLAudioElement | null = null;
for (const btn of $$<HTMLButtonElement>('[data-test]')) {
  const provider = btn.closest<HTMLElement>('.item')!.dataset.provider as Provider;
  btn.addEventListener('click', async () => {
    playing?.pause();
    speechSynthesis.cancel();
    btn.disabled = true;
    setStatus(provider, provider === 'piper' ? 'Đang tạo giọng (lần đầu hơi lâu)…' : 'Đang tạo giọng…', 'busy');
    try {
      if (provider === 'azure') azureHost(settings.azureRegion); // fail fast on a bad region
      const res: TtsReply = await chrome.runtime.sendMessage({ tts: splitText(SAMPLE), override: { provider } });
      if (res?.error) throw new Error(res.error);
      if (res.url) {
        playing = new Audio(res.url);
        await playing.play();
      } else {
        const u = new SpeechSynthesisUtterance(SAMPLE);
        u.lang = 'vi-VN';
        u.voice = speechSynthesis.getVoices().find((v) => v.name === res.system) ?? null;
        speechSynthesis.speak(u);
      }
      setStatus(provider, 'Đang phát', 'ok');
      if (provider === 'piper') renderPiper(); // the test may have downloaded the model
    } catch (e) {
      setStatus(provider, (e as Error).message, 'err');
    } finally {
      btn.disabled = false;
    }
  });
}

// ---- large title -> small title in the translucent bar ----
new IntersectionObserver(([e]) => document.body.classList.toggle('scrolled', !e.isIntersecting), { rootMargin: '-48px 0px 0px 0px' }).observe($('#title'));

// macOS calls Alt "Option"
if (/Mac/.test(navigator.platform)) for (const k of $$('kbd')) if (k.textContent === 'Alt') k.textContent = '⌥';

// ---- initial state ----
(async () => {
  settings = await loadSettings();
  for (const el of $$<HTMLInputElement | HTMLSelectElement>('[data-key]')) {
    const v = settings[el.dataset.key as keyof Settings];
    if (el.tagName !== 'SELECT' || el.id !== 'gcloud-voices') el.value = v;
  }
  for (const r of $$<HTMLInputElement>('input[name=azureVoice]')) r.checked = r.value === settings.azureVoice;
  showProvider(settings.provider);
  renderSystemVoices();
  renderPiper();
  loadGcloudVoices();
})();
