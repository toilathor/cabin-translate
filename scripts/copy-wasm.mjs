// WASM the Piper voice needs, copied into the extension (extensions can't load code from a CDN).
import { cpSync, mkdirSync } from 'node:fs';

mkdirSync('dist/ort', { recursive: true });
mkdirSync('dist/piper', { recursive: true });
cpSync('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', 'dist/ort/ort-wasm-simd-threaded.wasm');
cpSync('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', 'dist/ort/ort-wasm-simd-threaded.mjs');
for (const ext of ['wasm', 'data']) cpSync(`node_modules/@diffusionstudio/piper-wasm/build/piper_phonemize.${ext}`, `dist/piper/piper_phonemize.${ext}`);
