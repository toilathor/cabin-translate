// Piper models in OPFS (official rhasspy/piper-voices repo). Kept apart from piper.ts so the toolbar menu
// can list downloaded voices without loading the ONNX runtime.
const HF = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/vi/vi_VN';

export function modelUrl(id: string) {
  const m = id.match(/^vi_VN-(\w+)-(\w+)$/);
  if (!m) throw new Error(`giọng Piper không hợp lệ: ${id}`);
  return `${HF}/${m[1]}/${m[2]}/${id}.onnx`;
}

const modelsDir = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('piper', { create: true });

export async function storedVoices(): Promise<string[]> {
  const ids: string[] = [];
  for await (const name of (await modelsDir()).keys()) if (name.endsWith('.onnx')) ids.push(name.slice(0, -5));
  return ids;
}

/** A file from OPFS, downloading it first if needed. createWritable commits on close, so no half-written files. */
export async function cachedFile(name: string, url: string, onProgress?: (fraction: number) => void): Promise<Blob> {
  const dir = await modelsDir();
  try {
    return await (await dir.getFileHandle(name)).getFile();
  } catch {}
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`tải mô hình HTTP ${r.status}`);
  const total = Number(r.headers.get('content-length')) || 0;
  const parts: Uint8Array[] = [];
  let got = 0;
  for (const reader = r.body.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    if (total) onProgress?.(got / total);
  }
  const blob = new Blob(parts as BlobPart[]);
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await w.write(blob);
  await w.close();
  return blob;
}

export const configBlob = (id: string) => cachedFile(`${id}.json`, `${modelUrl(id)}.json`);

export async function downloadVoice(id: string, onProgress?: (fraction: number) => void) {
  await configBlob(id); // stored first: storedVoices() lists a voice once its .onnx exists
  await cachedFile(`${id}.onnx`, modelUrl(id), onProgress);
}

