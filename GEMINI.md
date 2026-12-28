# JanitorAI Liquid Glass (Zen Browser / Firefox + Chrome Extension + Safari Userscript)

- **Root:** `C:\Users\user\.gemini\antigravity\scratch\janitorai-liquid-glass`
- **Stack:** WXT `0.19.29`, React 19, Tailwind CSS v4, `@ui-sdk/core` & `@ui-sdk/react` (`0.1.0-beta.13`), Vitest `3.2.7`, `bilalgursen/liquid-glass` in `src/components/liquid-glass/`.
- **Hard rules (from `.agents/skills/liquid-glass/SKILL.md`):** Avoid editing `src/components/liquid-glass/` (only small patches: `glass-popup.tsx` `innerScrolled` + `--glass-tint` w/ alpha in `readColours()`, `dom-snapshot.ts` paint negative `z-index` fixed backdrop in place). No artificial linear background gradients.
- **Mount strategy:** Light DOM with `data-glass-skip` on `[data-lg-overlay-root]` so `dom-snapshot.ts` walks `document.body` directly. `src/styles/overlay.css` has NO Preflight.

## Commands
- `npm run typecheck` — `tsc --noEmit`
- `npm test` — `vitest run` (13 files / 82 tests, incl. `tests/design-system-invariants.test.ts` and `tests/card-tags-clamp.test.ts`)
- `npm run build:chrome` — builds `.output/chrome-mv3/manifest.json` (1.65 MB)
- `npm run build:firefox` — builds `.output/firefox-mv2/manifest.json` (1.65 MB, `gecko.id: liquid-glass@janitorai.local`, `gecko_android >= 128.0`)
- `npm run build:userscript` — builds single-file `.output/userscript/janitorai-liquid-glass.user.js` (1.29 MB, Safari iOS Userscripts/Stay)
- `npm run preview:ios` — opens `janitorai.com` in Playwright WebKit (`iPhone 15 Pro`) with the compiled userscript injected
- `npm run build:all` — builds Firefox, Chrome, and Userscript targets

## Architecture
- `src/storage/settings.ts` & `src/storage/updater.ts` — versioned (`schemaVersion: 1`) settings + GitHub Releases updater (`GM.xmlHttpRequest` / `GM_xmlhttpRequest` to bypass `janitorai.com` CSP `connect-src`, plain `fetch` fallback without `cache-control` on `api.github.com`).
- `src/entrypoints/popup/` & `public/icon/{16,32,48,96,128}.png` — Full macOS Tahoe Liquid Glass settings popup (all settings, gliding segmented capsules, smooth rAF sliders, Updates check, Reset defaults) + Tahoe droplet icons (`scripts/generate-icons.mjs`). WebExtension builds no longer inject settings into JanitorAI's DOM; `ChatFloatingDock` / `SettingsDrawer` is gated strictly on `showFloatingDock === true` (Safari iOS Userscript only).
- `src/adapters/` — `card-spotlight.ts` (cached DOMRect, GPU `::after` layer, `0.11ms` avg pointermove), `card-tags-clamp.ts` (uniform Strict Magazine Grid: 4 tag rows + `+N` pill, empty/clipped description flags, dynamic desc↔tag budget redistribution), `segmented-slider.ts` (scoped/debounced horizontal + vertical gliding capsules), `exit-animator.ts` (no style-attr thrash), `scroll-fade.ts`, `panel-transitions.ts`, `details-animator.ts`, `tag-colors.ts`, `route-observer.ts` (incl. `analytics`), `mobile-env.ts`, `cloudflare-guard.ts`, `firefox-webgl-bridge.ts`, `dom-bridge.ts`.
- `src/styles/` — `overlay.css`, `design-primitives.css` (unified `--lg-*` tokens incl. `--lg-surface-floating-dark`, low-specificity `:where()` semantic Tahoe layer loaded before route skins; contract in `docs/design-system.md`), `chat-skin.css` (2-line bot title, edit mode, assistant menu, zero hover bar, clean open-drawer header), `character-skin.css` (pinned comments, 0-token accordions, 4 confirmation dialogs, stats tooltips), `site-skin.css` (thin `@import` barrel over `src/styles/site/{shared,workspace,catalog,profile,scripts}.css` — event palettes preserved on `:not([class*="_wrapperDefault_"])`, unclipped ribbon capsules, search/filter/subscriptions overhaul, tag chevron clearance, dark smoked glass controls on light profiles), `mobile-skin.css`.
- `src/shell/` — `mount-shell.tsx`, `GlassShellRoot.tsx`, `SiteBackdropLayer.tsx`, `TahoeSilkCanvas.tsx`, `SiteSwitchesBridge.tsx` (expanded to Chakra/`role="switch"`), `ChatFloatingDock.tsx`, `SettingsDrawer.tsx`, `NativeControlsBridge.tsx`, `CharacterControlsBridge.tsx`.

## Live Chrome DevTools Workflow
- Configured in `C:\Users\user\.gemini\config\mcp_config.json` with `--autoConnect` + `--categoryExtensions` to attach to the user's logged-in Chrome (`magiclbpkiflmnijjogenhgmhfmgokdc`).

## Gotchas
- **Chat virtualizer:** Never override `padding`/`margin`/`overflow`/`clip-path` on `LI._messageDisplayWrapper_` or `_scroller_`.
- **Event cards (`_wrapperHalloween_`, etc.):** Keep gradient/star stripping scoped to `.pp-cc-wrapper[class*="_wrapperDefault_"]`, while keeping `.pp-cc-ribbon` / `.pp-cc-ribbon-wrap` glass capsule styling on all `.pp-cc-wrapper` cards so stats badges never clip.
- **Userscript CSP & Stay:** `janitorai.com` CSP `connect-src` blocks `api.github.com`/`github.com` under `@grant none`; keep `@grant GM_xmlhttpRequest`/`GM.xmlHttpRequest` + `@connect` headers in `vite.userscript.config.ts`. `scripts/serve-userscript.mjs` serves `BASE_VERSION.<seq>` from `package.json` and replaces existing `@updateURL`/`@downloadURL`.
