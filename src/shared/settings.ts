/** Voice settings, kept in chrome.storage.local (this machine only; API keys never leave it except to their own API). */
export type Provider = 'gtranslate' | 'azure' | 'gcloud' | 'piper' | 'system';

export type Settings = {
  provider: Provider;
  azureKey: string;
  azureRegion: string;
  azureVoice: string;
  gcloudKey: string;
  gcloudVoice: string;
  piperVoice: string;
  systemVoice: string; // '' = the browser's default Vietnamese voice
};

export const DEFAULTS: Settings = {
  provider: 'gtranslate',
  azureKey: '',
  azureRegion: 'southeastasia',
  azureVoice: 'vi-VN-NamMinhNeural',
  gcloudKey: '',
  gcloudVoice: 'vi-VN-Neural2-D',
  piperVoice: 'vi_VN-vais1000-medium',
  systemVoice: '',
};

export const PROVIDER_NAMES: Record<Provider, string> = {
  gtranslate: 'Google Dịch',
  azure: 'Microsoft Azure',
  gcloud: 'Google Cloud',
  piper: 'Piper',
  system: 'Giọng của máy',
};

export const PIPER_VOICES = [
  { id: 'vi_VN-vais1000-medium', name: 'VAIS1000', note: 'chất lượng vừa · 63 MB' },
  { id: 'vi_VN-25hours_single-low', name: '25hours', note: 'chất lượng thấp · 63 MB' },
  { id: 'vi_VN-vivos-x_low', name: 'VIVOS', note: 'chất lượng rất thấp · 28 MB' },
];

export async function loadSettings(): Promise<Settings> {
  const { settings } = await chrome.storage.local.get('settings');
  return { ...DEFAULTS, ...(settings as Partial<Settings> | undefined) };
}

export async function saveSettings(patch: Partial<Settings>) {
  await chrome.storage.local.set({ settings: { ...(await loadSettings()), ...patch } });
}
