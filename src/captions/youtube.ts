// Everything that touches YouTube internals lives here, so breakage stays in one file.
import type { Segment } from '../shared/types';
import { mergeShort, originalAudioLang, parseJson3, pickTrack, type CaptionTrack } from './parse';

type Player = HTMLElement & {
  getPlayerResponse?(): any;
  getVideoData?(): { video_id: string };
  loadModule?(m: string): void;
  unloadModule?(m: string): void;
  setOption?(m: string, k: string, v: unknown): void;
  getOption?(m: string, k: string): any;
};

async function waitFor<T>(fn: () => T | null | undefined, ms = 10_000): Promise<T | null> {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 250))) {
    const v = fn();
    if (v) return v;
  }
  return null;
}

/** tlang asks YouTube's own machine translation for that language (free, same timing as the source track). */
function json3Url(url: string, track: CaptionTrack, tlang?: string): string {
  const u = new URL(url, location.origin);
  u.searchParams.set('fmt', 'json3');
  u.searchParams.set('lang', track.languageCode);
  if (tlang) u.searchParams.set('tlang', tlang);
  else u.searchParams.delete('tlang');
  if (track.kind) u.searchParams.set('kind', track.kind);
  else u.searchParams.delete('kind');
  return u.href;
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`timedtext HTTP ${res.status}`);
  return res.text();
}

/**
 * Returns a timedtext URL that actually serves this video's captions. baseUrl alone often returns an
 * empty body now (needs a "pot" token); then reuse the URL the player itself requested, turning
 * captions on briefly if it has not yet.
 */
async function captionSource(p: Player, videoId: string, track: CaptionTrack): Promise<string> {
  if ((await fetchText(json3Url(track.baseUrl, track))).trim()) return track.baseUrl;

  const find = () =>
    performance
      .getEntriesByType('resource')
      .map((e) => e.name)
      .reverse()
      .find((n) => n.includes('/api/timedtext') && n.includes(`v=${videoId}`) && n.includes('pot='));

  let url = find();
  if (!url) {
    const wasOn = !!p.getOption?.('captions', 'track')?.languageCode;
    p.loadModule?.('captions');
    p.setOption?.('captions', 'track', { languageCode: track.languageCode });
    url = (await waitFor(find, 8_000)) ?? undefined;
    if (!wasOn) p.unloadModule?.('captions');
  }
  if (!url) throw new Error('Không lấy được URL phụ đề có token (pot) từ player');
  return url;
}

async function fetchJson3(url: string) {
  const text = await fetchText(url);
  if (!text.trim()) throw new Error('timedtext trả về rỗng');
  return JSON.parse(text);
}

export async function getSegments(videoId: string): Promise<Segment[]> {
  const p = await waitFor(() => {
    const el = document.getElementById('movie_player') as Player | null;
    return el?.getVideoData?.().video_id === videoId ? el : null;
  });
  if (!p) throw new Error('trình phát YouTube chưa sẵn sàng');

  const res = p.getPlayerResponse?.();
  // Vietnamese originals can still carry an "en" track (from YouTube's auto-dub); nothing to translate there.
  const spoken = originalAudioLang(res?.streamingData?.adaptiveFormats ?? []);
  const tracks: CaptionTrack[] = res?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  const track = pickTrack(tracks, spoken);
  // auto captions in Vietnamese mean Vietnamese speech (single-audio videos have no audioTrack info)
  if (spoken?.startsWith('vi') || (track?.kind === 'asr' && track.languageCode.startsWith('vi'))) {
    throw new Error('video gốc đã là tiếng Việt');
  }
  if (!track) throw new Error('video không có phụ đề nào để dịch');

  const src = await captionSource(p, videoId, track);
  const [en, vi] = await Promise.all([fetchJson3(json3Url(src, track)), fetchJson3(json3Url(src, track, 'vi'))]);
  return mergeShort(parseJson3(en, vi));
}
