---
name: security-check
description: Security check for the YT Dub (cabin-translate) Chrome extension. Use when the user asks to check security, audit the code for vulnerabilities, review permissions/CSP/messaging/API keys, or before a release. Read-only audit that reports ranked findings with file:line references.
---

# Security check: YT Dub (Chrome extension, MV3)

Read-only audit. Do not edit code unless the user asks for fixes. Report in Vietnamese.

## What this project is

- Chrome MV3 extension (`public/manifest.json`, v0.6.0). Content scripts run on `<all_urls>` (`main.js` in the MAIN world, `bridge.js` in the isolated world, all frames).
- Background service worker `bg.js` (`src/bg/`) calls external TTS/translate APIs: Azure Speech, Google Cloud TTS (API key), Google Translate endpoints.
- Offscreen document (`src/offscreen/`) plays audio. Options page and popup store settings in `chrome.storage.local` (`src/shared/settings.ts`), including API keys (`gcloudKey`, Azure key).
- Page <-> extension bridge uses `window.postMessage` (`src/shared/rpc.ts`, `src/subtitles/prefs.ts`, `src/subtitles/overlay.ts`, `public/bridge.js`).
- Build: `tsc` + `vite build` + `scripts/copy-wasm.mjs` (Piper wasm, onnxruntime-web). Output in `dist/`.

## Checklist (run in order)

1. **Scope and inventory**
   - `git status` and `git log --oneline -20`: what changed recently.
   - List entry points: `src/**/*.ts`, `public/bridge.js`, `public/manifest.json`, `popup.html`, `options.html`, `offscreen.html`.

2. **Manifest and permissions** (`public/manifest.json`)
   - `host_permissions` should list only the hosts the code calls. Flag any broader host or `<all_urls>` in host_permissions.
   - Permissions: only `storage`, `offscreen` should be needed. Flag extras.
   - `content_scripts` on `<all_urls>` with `all_frames: true`: confirm it is needed. Check what `main.js` does in the MAIN world (it can read page JS globals).
   - CSP: `script-src 'self' 'wasm-unsafe-eval'`. Flag any `unsafe-eval`, remote script, or relaxed `connect-src`/`object-src`.
   - `web_accessible_resources`: none should expose sensitive files.

3. **Messaging trust boundaries**
   - `public/bridge.js`: it forwards `d.payload` from `window.message` straight to `chrome.runtime.sendMessage`. Check whether any page script can make the background run privileged actions (open options, write `prefs`, call TTS with the user's keys). Verify the origin/source check (`event.source === window`, type allowlist) on every message.
   - `src/bg/index.ts` and `src/offscreen/index.ts` `onMessage` handlers: check that sender is validated (`sender.id === chrome.runtime.id` for internal messages), message `type`/`target` is allowlisted, and inputs are validated (text length, voice name, region string).
   - `src/shared/rpc.ts`: check reply matching by `id` and that responses are not trusted as code.
   - `src/subtitles/prefs.ts`: `yt-dub-save-prefs` payload must be sanitized before storage (`clean` in bridge.js is the only filter; verify it).

4. **XSS and DOM sinks** (content scripts run on arbitrary sites)
   - grep: `innerHTML|outerHTML|insertAdjacentHTML|document.write|srcdoc|eval|new Function|setTimeout\(\s*['"]`.
   - Caption and subtitle text is untrusted: must use `textContent` (overlay.ts already does; check any new code).
   - Check `src/captions/parse.ts` and `youtube.ts`: JSON from YouTube and any URL built from page data must be validated (`URL` parsing, host check) before `fetch`.

5. **Secrets and keys**
   - grep for hardcoded keys/tokens: `AIza`, `api[_-]?key`, `secret`, `token`, `Bearer`, `Ocp-Apim-Subscription-Key`, `-----BEGIN`. Check `.env*`, `dist/`, `public/`, `tests/` fixtures.
   - API keys must not be logged (`console.log` of settings), must not be placed in URLs (Google TTS uses the `X-Goog-Api-Key` header; keep it that way, do not move it to `?key=`), and must not be sent to hosts other than their own API.
   - Check `.gitignore` covers anything secret. Check `dist/` for leaked keys before shipping.
   - Check `src/options/index.ts` key display: input type should be `password` where appropriate.

6. **Network and data exposure**
   - List every `fetch(` and its destination. Each must be a known host from the manifest. Check `credentials` (`omit` is used for public endpoints; keep it).
   - Text sent to third-party services (translate, TTS): confirm only subtitle text is sent, never page URLs with personal data, cookies, or the user's full history. Mention this data flow in the report.
   - Check `fetch` of Piper model and wasm (`src/shared/piper-store.ts`): verify URL source is fixed, and check integrity (hash/size) if models are cached and executed.

7. **Storage**
   - `chrome.storage.local` holds keys in plain text. Note this as a risk (any extension page or compromised content script path can read it). Do not suggest `chrome.storage.session` for persistent keys without checking the requirement.
   - `storage.onChanged` listeners: check they do not trust values blindly.

8. **Dependencies and build**
   - Run `npm audit --omit=dev` (report result; do not run `npm audit fix` without asking).
   - Check `package-lock.json` is committed and versions are pinned for `onnxruntime-web`, `@diffusionstudio/piper-wasm`.
   - Run `npm test` and `npm run build` to confirm the build passes; flag any warning about eval or unsafe code.

9. **Error handling and logging**
   - Errors must not leak API responses that contain keys or full request headers to the page.
   - Check `console.*` calls in `src/` for sensitive data.

## Output format

Start with a one-line verdict (số lượng lỗi theo mức: Nghiêm trọng / Cao / Trung bình / Thấp).

Then a ranked table or list. For each finding:
- **Mức độ** and short title
- **Vị trí**: `path/to/file.ts:line`
- **Vì sao nguy hiểm**: concrete attack scenario in one or two sentences (who can trigger it: a malicious web page, another extension, a network attacker, or a local user)
- **Gợi ý sửa**: smallest fix

Then list:
- **Đã kiểm tra và ổn**: short bullets, so the user knows what was covered.
- **Chưa kiểm tra được**: anything you could not verify (for example, runtime behavior in Chrome, the content of `dist/`).

Do not invent findings. If you have no evidence for a line in the file, do not report it. Quote the code you rely on. Never print full API key values in the report; show only the first 4 characters and mask the rest.

## Rules

- Read-only. Do not change files, do not run `npm audit fix`, do not publish, do not commit.
- Do not send source code or keys to external services.
- If the user asks to fix findings, make the fixes in a separate step, one finding at a time, and rerun `npm test` and `npm run build` after.
