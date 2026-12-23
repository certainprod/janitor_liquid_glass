# JanitorAI Liquid Glass (Zen Browser / Firefox Extension)

- **Root:** `C:\Users\user\.gemini\antigravity\scratch\janitorai-liquid-glass`
- **Stack:** WXT `0.19.29`, React 19, Tailwind CSS v4, `@ui-sdk/core` & `@ui-sdk/react` (`0.1.0-beta.13`), Vitest `3.2.7`, `bilalgursen/liquid-glass` copied verbatim to `src/components/liquid-glass/`.
- **Hard rules (from `.agents/skills/liquid-glass/SKILL.md`):** Never edit files inside `src/components/liquid-glass/`; customize only via props, `className`, or `--glass-tint`. No artificial background gradients.
- **Mount strategy:** Light DOM with `data-glass-skip` on `[data-lg-overlay-root]` so `dom-snapshot.ts` walks `document.body` directly to refract real JanitorAI content. `src/styles/overlay.css` imports Tailwind `theme.css` + `utilities.css` (NO Preflight).

## Commands
- `npm run typecheck` — `tsc --noEmit`
- `npm test` — `vitest run` (6 files / 23 tests)
- `npm run build:firefox` — builds `.output/firefox-mv2/manifest.json` (Zen/Firefox compatible, `gecko.id: liquid-glass@janitorai.local`)
- `npm run zip:firefox` — package archive

## Architecture
- `src/storage/settings.ts` — versioned (`schemaVersion: 1`) settings in `storage.local`
- `src/adapters/` — `cloudflare-guard.ts`, `firefox-webgl-bridge.ts`, `route-observer.ts`, `janitor-selectors.ts`, `dom-bridge.ts`
- `src/styles/chat-skin.css` — chat-only adaptive CSS skin scoped to `html[data-lg-jai="on"][data-lg-route="chat"]`
- `src/shell/` — `GlassShellRoot.tsx`, `ChatFloatingDock.tsx` (`GlassButtonGroup`), `SettingsDrawer.tsx` (`GlassPopover`, `GlassTabs`, `Switch`), `ErrorBoundary.tsx`, `Icons.tsx`
- `src/entrypoints/content.tsx` — mounts/unmounts skin + overlay safely
- `src/entrypoints/popup/` — master kill-switch, render mode toggle, reset defaults

## Status & Next Steps
- **Done:** MVP for `/chats/*`; audit fixes; Firefox/Zen WebGL2 runtime bridge (`firefox-webgl-bridge.ts`: `requestIdleCallback` window-binding + `CanvasRenderingContext2D.drawImage` 2D+WebGL2 taint guard with teardown); `Clear`/`Tinted` wired via `data-lg-material` + `--glass-tint`; removed double `backdrop-filter` lag on WebGL2 popover; `tempo="quick"` + crisp resting composer border.
- **Gotchas:** `GlassPopoverContent` ignores `side` unless `over="edge"`. `PopoverContent` portals to `document.body` outside `[data-lg-overlay-root]` (exclude `:not([data-glass-popup])` in `chat-skin.css`). Content-script `history.pushState` patch does NOT see page navigation — polling is authoritative. Local 4-line patch in `glass-popup.tsx` (`innerScrolled` flag) lowers snapshot throttle from `120 ms` to `16 ms` during nested container scroll.
- **Next:** Verify WebGL2 refraction, zero `SecurityError` spam, and smooth popover animation live in Zen (`about:debugging` → Reload `firefox-mv2\manifest.json` + `Ctrl+Shift+R`).
