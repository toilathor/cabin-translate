// Google Translate's free web endpoint (unofficial, like the voice): many lines per request.
export async function translate(texts: string[]): Promise<string[]> {
  const body = new URLSearchParams(texts.map((q) => ['q', q]));
  const r = await fetch('https://translate.googleapis.com/translate_a/t?client=gtx&sl=auto&tl=vi', { method: 'POST', body, credentials: 'omit' });
  if (!r.ok) throw new Error(`Google Dịch HTTP ${r.status}`);
  const j: unknown = await r.json();
  // [["bản dịch","en"], …]; a single line may come back as ["bản dịch","en"] or "bản dịch"
  const items = texts.length === 1 && !Array.isArray((j as unknown[])[0]) ? [j] : (j as unknown[]);
  return items.map((x) => (typeof x === 'string' ? x : Array.isArray(x) && typeof x[0] === 'string' ? x[0] : ''));
}
