import { loadSettings, PIPER_VOICES, PROVIDER_NAMES, saveSettings, type Settings } from '../shared/settings';
import { storedVoices } from '../shared/piper-store';
import { DEFAULT_PREFS, type Prefs } from '../subtitles/prefs';

const $ = <T extends Element>(sel: string) => document.querySelector<T>(sel)!;
const $$ = <T extends Element>(sel: string) => [...document.querySelectorAll<T>(sel)];

// ---- viewer toggles: the same prefs YouTube tabs follow live (see public/bridge.js) ----
let prefs: Prefs = { ...DEFAULT_PREFS };
const savePrefs = (patch: Partial<Prefs>) => {
  prefs = { ...prefs, ...patch };
  renderPrefs();
  return chrome.storage.local.set({ prefs });
};

function renderPrefs() {
  for (const sw of $$<HTMLInputElement>('[data-pref]')) sw.checked = Boolean(prefs[sw.dataset.pref as keyof Prefs]);
  for (const r of $$<HTMLInputElement>('input[name=top]')) r.checked = r.value === String(prefs.top);
  $<HTMLOutputElement>('#size').value = `${prefs.size.toFixed(1)}×`;
  for (const b of $$<HTMLButtonElement>('[data-step]')) b.disabled = Number(b.dataset.step) < 0 ? prefs.size <= 0.5 : prefs.size >= 2.5;
}

for (const sw of $$<HTMLInputElement>('[data-pref]')) sw.addEventListener('change', () => savePrefs({ [sw.dataset.pref!]: sw.checked }));
for (const r of $$<HTMLInputElement>('input[name=top]')) r.addEventListener('change', () => savePrefs({ top: r.value === 'true' }));
for (const b of $$<HTMLButtonElement>('[data-step]'))
  b.addEventListener('click', () => savePrefs({ size: Math.min(2.5, Math.max(0.5, +(prefs.size + Number(b.dataset.step)).toFixed(1))) }));

// ---- voices: everything ready to use, one tap away; the rest points to the settings page ----
type VoiceChoice = { label: string; tile: string; color: string; patch?: Partial<Settings>; selected: boolean; missing?: string };

const openSettings = () => (chrome.runtime.openOptionsPage(), window.close());
$('#more').addEventListener('click', openSettings);

function choices(s: Settings, piper: string[]): VoiceChoice[] {
  const list: VoiceChoice[] = [{ label: 'Google Dịch', tile: 'G', color: '#34c759', patch: { provider: 'gtranslate' }, selected: s.provider === 'gtranslate' }];
  const azure = { tile: 'A', color: '#0a84ff' };
  if (s.azureKey)
    for (const [voice, name] of [['vi-VN-HoaiMyNeural', 'HoaiMy · nữ'], ['vi-VN-NamMinhNeural', 'NamMinh · nam']])
      list.push({ ...azure, label: `Azure · ${name}`, patch: { provider: 'azure', azureVoice: voice }, selected: s.provider === 'azure' && s.azureVoice === voice });
  else list.push({ ...azure, label: 'Microsoft Azure', missing: 'Chưa có key', selected: false });
  const gcloud = { tile: 'C', color: '#ff9f0a' };
  if (s.gcloudKey)
    list.push({ ...gcloud, label: `Google Cloud · ${s.gcloudVoice.replace('vi-VN-', '')}`, patch: { provider: 'gcloud' }, selected: s.provider === 'gcloud' });
  else list.push({ ...gcloud, label: 'Google Cloud', missing: 'Chưa có key', selected: false });
  const ready = PIPER_VOICES.filter((v) => piper.includes(v.id));
  for (const v of ready)
    list.push({ tile: 'P', color: '#af52de', label: `Piper · ${v.name}`, patch: { provider: 'piper', piperVoice: v.id }, selected: s.provider === 'piper' && s.piperVoice === v.id });
  if (!ready.length) list.push({ tile: 'P', color: '#af52de', label: 'Piper (offline)', missing: 'Chưa tải giọng', selected: false });
  list.push({ tile: 'M', color: '#8e8e93', label: s.systemVoice ? `Máy · ${s.systemVoice}` : 'Giọng của máy', patch: { provider: 'system' }, selected: s.provider === 'system' });
  return list;
}

function currentLabel(s: Settings) {
  const voice = s.provider === 'azure' ? s.azureVoice.replace(/^vi-VN-|Neural$/g, '') : s.provider === 'piper' ? PIPER_VOICES.find((v) => v.id === s.piperVoice)?.name : s.provider === 'gcloud' ? s.gcloudVoice.replace('vi-VN-', '') : '';
  return `Giọng: ${PROVIDER_NAMES[s.provider]}${voice ? ` · ${voice}` : ''}`;
}

async function renderVoices() {
  const [s, piper] = await Promise.all([loadSettings(), storedVoices().catch(() => [] as string[])]);
  $('#current').textContent = currentLabel(s);
  $('#voices').replaceChildren(
    ...choices(s, piper).map((c) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'row voice-row';
      row.setAttribute('role', 'radio');
      row.setAttribute('aria-checked', String(c.selected));
      if (c.missing) row.setAttribute('aria-disabled', 'true');
      const tile = Object.assign(document.createElement('span'), { className: 'tile', textContent: c.tile });
      tile.style.setProperty('--tile', c.color);
      const name = Object.assign(document.createElement('span'), { className: 'name', textContent: c.label });
      row.append(tile, name);
      if (c.missing) row.append(Object.assign(document.createElement('span'), { className: 'chip', textContent: c.missing }));
      row.append(Object.assign(document.createElement('span'), { className: 'check' }));
      row.addEventListener('click', async () => {
        if (!c.patch) return openSettings();
        await saveSettings(c.patch);
        renderVoices();
      });
      return row;
    }),
  );
}

(async () => {
  const stored = (await chrome.storage.local.get('prefs')).prefs as Partial<Prefs> | undefined;
  prefs = { ...DEFAULT_PREFS, ...stored };
  renderPrefs();
  renderVoices();
})();
