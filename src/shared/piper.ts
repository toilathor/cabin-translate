// Piper TTS, offline in the browser: espeak-ng phonemizer (WASM) + ONNX model (see piper-store.ts).
// The WASM ships inside the extension.
import createPiperPhonemize from '@diffusionstudio/piper-wasm/build/piper_phonemize.js';
import * as ort from 'onnxruntime-web/wasm';
import { cachedFile, configBlob, modelUrl } from './piper-store';

type PiperConfig = {
  espeak: { voice: string };
  audio: { sample_rate: number };
  num_speakers: number;
  inference: { noise_scale: number; length_scale: number; noise_w: number };
  phoneme_id_map: Record<string, number[]>;
};

/** Phoneme ids the way piper builds them: ^, each phoneme followed by the pad _, then $. Unknown phonemes are dropped. */
export function phonemeIds(phonemes: string[], map: Record<string, number[]>): number[] {
  const ids = [...map['^']];
  for (const p of phonemes) if (map[p]) ids.push(...map[p], ...map['_']);
  ids.push(...map['$']);
  return ids;
}

/** espeak-ng phonemes, one array per sentence. */
async function phonemize(text: string, voice: string): Promise<string[][]> {
  const lines: string[] = [];
  const mod = await createPiperPhonemize({
    print: (line: string) => lines.push(line),
    printErr: (msg: string) => console.warn('[piper]', msg),
    locateFile: (f: string) => chrome.runtime.getURL(f.endsWith('.wasm') ? 'piper/piper_phonemize.wasm' : 'piper/piper_phonemize.data'),
  });
  mod.callMain(['-l', voice, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']); // synchronous
  return lines.map((l) => JSON.parse(l).phonemes as string[]);
}

/** 16-bit mono WAV. */
export function wav(pcm: Float32Array, sampleRate: number): Blob {
  const b = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  b.setUint32(4, 36 + pcm.length * 2, true);
  str(8, 'WAVEfmt ');
  b.setUint32(16, 16, true);
  b.setUint16(20, 1, true); // PCM
  b.setUint16(22, 1, true); // mono
  b.setUint32(24, sampleRate, true);
  b.setUint32(28, sampleRate * 2, true);
  b.setUint16(32, 2, true);
  b.setUint16(34, 16, true);
  str(36, 'data');
  b.setUint32(40, pcm.length * 2, true);
  pcm.forEach((s, i) => b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true));
  return new Blob([b.buffer], { type: 'audio/wav' });
}

const loaded = new Map<string, Promise<{ cfg: PiperConfig; session: ort.InferenceSession }>>();

function load(id: string) {
  let p = loaded.get(id);
  if (!p) {
    p = (async () => {
      ort.env.wasm.wasmPaths = chrome.runtime.getURL('ort/'); // bundled, not the CDN default
      const cfg: PiperConfig = JSON.parse(await (await configBlob(id)).text());
      const model = await cachedFile(`${id}.onnx`, modelUrl(id));
      return { cfg, session: await ort.InferenceSession.create(await model.arrayBuffer(), { executionProviders: ['wasm'] }) };
    })();
    loaded.set(id, p);
    p.catch(() => loaded.delete(id));
  }
  return p;
}

export async function synthesize(id: string, text: string): Promise<Blob> {
  const { cfg, session } = await load(id);
  const { noise_scale, length_scale, noise_w } = cfg.inference;
  const chunks: Float32Array[] = [];
  for (const phonemes of await phonemize(text, cfg.espeak.voice)) {
    const ids = phonemeIds(phonemes, cfg.phoneme_id_map);
    const feeds: Record<string, ort.Tensor> = {
      input: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]),
      input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
      scales: new ort.Tensor('float32', Float32Array.from([noise_scale, length_scale, noise_w]), [3]),
    };
    if (cfg.num_speakers > 1) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([0n]), [1]);
    chunks.push((await session.run(feeds)).output.data as Float32Array);
  }
  const pcm = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  chunks.reduce((off, c) => (pcm.set(c, off), off + c.length), 0);
  return wav(pcm, cfg.audio.sample_rate);
}
