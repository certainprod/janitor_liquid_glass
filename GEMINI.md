# JanitorAI Liquid Glass (Zen Browser / Firefox Extension)

- **Root:** `C:\Users\user\.gemini\antigravity\scratch\janitorai-liquid-glass`
- **Stack:** WXT `0.19.29`, React 19, Tailwind CSS v4, `@ui-sdk/core` & `@ui-sdk/react` (`0.1.0-beta.13`), Vitest `3.2.7`, `bilalgursen/liquid-glass` in `src/components/liquid-glass/`.
- **Hard rules (from `.agents/skills/liquid-glass/SKILL.md`):** Avoid editing `src/components/liquid-glass/` (only existing 4-line `innerScrolled` patch in `glass-popup.tsx`). No artificial linear background gradients.
- **Mount strategy:** Light DOM with `data-glass-skip` on `[data-lg-overlay-root]` so `dom-snapshot.ts` walks `document.body` directly. `src/styles/overlay.css` has NO Preflight.

## Commands
- `npm run typecheck` — `tsc --noEmit`
- `npm test` — `vitest run` (6 files / 24 tests)
- `npm run build:firefox` — builds `.output/firefox-mv2/manifest.json` (`gecko.id: liquid-glass@janitorai.local`)
- `npm run zip:firefox` — package archive

## Architecture
- `src/storage/settings.ts` — versioned (`schemaVersion: 1`) settings (`enabled`, `renderMode`, `material`, `chatBubbleGlass`, `dockPosition`, `chatBackdrop: 'art'|'grid'|'dots'|'plain'`)
- `src/adapters/` — `cloudflare-guard.ts`, `firefox-webgl-bridge.ts`, `route-observer.ts`, `janitor-selectors.ts`, `dom-bridge.ts`
- `src/styles/chat-skin.css` — chat-only adaptive CSS skin scoped to `html[data-lg-jai="on"][data-lg-route="chat"]`
- `src/shell/` — `GlassShellRoot.tsx`, `ChatFloatingDock.tsx`, `SettingsDrawer.tsx` (`Backdrop` tabs added), `ErrorBoundary.tsx`, `Icons.tsx`
- `src/entrypoints/content.tsx` — mounts/unmounts skin + overlay, exposes `--lg-jai-art-url` from bot avatar CSS (no canvas CORS taint)

## Status & Gotchas
- **Done:** WebGL2 Zen/Firefox bridge (zero `SecurityError` spam); `Clear`/`Tinted`; `Backdrop` switcher (`Art` blurred bot avatar, `Grid`, `Dots`, `Plain`); `GlassButton (Clear)` `Artemis` header pill; glass composer (`#3291FF` focus); two-way Chakra/Radix menu animations; glass `_menuList_` & `_panel_rum1c_` (`Settings / Memory / Customize`).
- **Gotchas:**
  - **Never** override `padding`/`margin`/`overflow`/`clip-path` on `LI._messageDisplayWrapper_` or `_scroller_` — JanitorAI uses a virtualized list, so box-model edits break row heights and clip/scroll messages.
  - Keep stacking order: `_accordionPanel_` (`z-index: 35`) > `_headerContainer_` (`30`) > `_chatInputContainer_` (`20`) > `_scroller_` (`1`).
  - `_customDividerText_` nested button reset needs higher specificity than `[class*="_headerContainer_"] button`.
- **Next:** Verify latest virtualizer-safe `chat-skin.css` fix in Zen (`about:debugging` → Reload `firefox-mv2\manifest.json` + `Ctrl+Shift+R`), then polish remaining corner/glass details if any.
