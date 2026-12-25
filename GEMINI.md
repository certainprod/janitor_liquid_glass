# JanitorAI Liquid Glass (Zen Browser / Firefox + Chrome Extension)

- **Root:** `C:\Users\user\.gemini\antigravity\scratch\janitorai-liquid-glass`
- **Stack:** WXT `0.19.29`, React 19, Tailwind CSS v4, `@ui-sdk/core` & `@ui-sdk/react` (`0.1.0-beta.13`), Vitest `3.2.7`, `bilalgursen/liquid-glass` in `src/components/liquid-glass/`.
- **Hard rules (from `.agents/skills/liquid-glass/SKILL.md`):** Avoid editing `src/components/liquid-glass/` (only small patches: `glass-popup.tsx` `innerScrolled` + `--glass-tint` w/ alpha in `readColours()`, `dom-snapshot.ts` paint negative `z-index` fixed backdrop in place). No artificial linear background gradients.
- **Mount strategy:** Light DOM with `data-glass-skip` on `[data-lg-overlay-root]` so `dom-snapshot.ts` walks `document.body` directly. `src/styles/overlay.css` has NO Preflight.

## Commands
- `npm run typecheck` — `tsc --noEmit`
- `npm test` — `vitest run` (8 files / 35 tests)
- `npm run build:chrome` — builds `.output/chrome-mv3/manifest.json`
- `npm run build:firefox` — builds `.output/firefox-mv2/manifest.json` (`gecko.id: liquid-glass@janitorai.local`, `gecko_android >= 128.0`)
- `npm run build:userscript` — builds single-file `.output/userscript/janitorai-liquid-glass.user.js` (Safari iOS via Userscripts/Stay & Android)
- `npm run build:all` — builds Firefox, Chrome, and Userscript targets
- `.github/workflows/build-safari-ios.yml` — automated `macos-latest` Xcode build producing unsigned Safari iOS `.ipa` + Xcode project + `.user.js`

## Architecture
- `src/storage/settings.ts` — versioned (`schemaVersion: 1`) settings (`enabled`, `renderMode`, `material`, `chatBubbleGlass`, `dockPosition`, `chatBackdrop: 'art'|'tahoe'|'grid'|'dots'|'plain'`, `chatWidth: 'compact'|'standard'|'wide'`, `glassBlur: 'soft'|'standard'|'deep'`, `artBlur`, `artBrightness`, `siteBackdrop: 'tahoe'|'dark_stock'|'ti_black'|'ti_blue'|'bb_gray'`, default `'tahoe'`)
- `src/adapters/` — `cloudflare-guard.ts`, `firefox-webgl-bridge.ts`, `mobile-env.ts` (`isIOSSafari`/`isTouchMobile`/`data-lg-mobile`/`data-lg-ios`), `route-observer.ts` (`chat` | `character` | `catalog` | `my_chats` | `my_characters` | `my_personas` | `create_character` | `scripts` | `profile` | `settings` | `media` | `plus` | `other`, `isSiteSkinRoute()`), `exit-animator.ts`, `details-animator.ts`, `panel-transitions.ts`, `scroll-fade.ts`, `card-spotlight.ts`, `segmented-slider.ts`, `janitor-selectors.ts`, `dom-bridge.ts`
- `src/styles/` — `overlay.css` (portal slots, dark glass tokens & mobile bottom-sheet), `chat-skin.css`, `character-skin.css`, `site-skin.css`, `mobile-skin.css` (iOS safe-area insets, `100dvh`, 16px anti-zoom, 60fps card blur budget, `@media (hover: none)`)
- `src/shell/` — `mount-shell.tsx` (shared WebExtension + Userscript bootstrapper), `GlassShellRoot.tsx`, `SiteBackdropLayer.tsx` + `TahoeSilkCanvas.tsx` (static on mobile/reduced-motion), `ChatSettingsSection.tsx`, `SiteSettingsSection.tsx`, `ChatFloatingDock.tsx` (`visualViewport` keyboard-aware), `SettingsDrawer.tsx`, `NativeControlsBridge.tsx`, `CharacterControlsBridge.tsx`
- `src/entrypoints/content.tsx` & `src/userscript/index.tsx` — WebExtension & Safari iOS Userscript entrypoints (`settings.ts` falls back to `localStorage` + defaults mobile to `renderMode: 'lite'`)

## Live Chrome DevTools Workflow
- Configured in `C:\Users\user\.gemini\config\mcp_config.json` with direct `node` + `--autoConnect` + `--categoryExtensions` + `--workspace=...` to attach to the user's logged-in Chrome (avoids Cloudflare 403 on fresh Puppeteer profiles).

## Gotchas & Next
- **Chat virtualizer:** Never override `padding`/`margin`/`overflow`/`clip-path` on `LI._messageDisplayWrapper_` or `_scroller_`.
- **Header tabs (`_nav_85eqn_`):** Native `span._pill_85eqn_` is `border-radius: 4px` grey behind rounded tabs — hidden in `site-skin.css`.
- **Catalog cards (`.pp-cc-wrapper`, `_chatCard_1qat4_`, `.hp-plus-grid-card`):** Native purple gradient layers (`.pp-cc-gradient-1/2/3`, `_gradientBorder_1qat4_`/`_backgroundOverlay_1qat4_`/`_gradientOverlay_1qat4_`/`_fadeOverlay_1qat4_`), `.pp-cc-ribbon-wrap` clip-path, `.pp-cc-star`, and `janitor+` conic `::after` / `_foil_` / `_glint_` are stripped so all cards share clean neutral dark glass (`22px` outer / `14px` art).
- **`/search` sort dropdown:** `_orderSelectAuth_rncsm_` is `position: absolute` natively — `site-skin.css` sets `position: static` inside `_filtersDesktop_rncsm_` with `flex-wrap: wrap`.
- **Next:** Optional Poster Cards / compact tags toggle in `SettingsDrawer`, and polish remaining secondary routes (`/character`, `/my_chats`, `/profile-settings`, `/create_character`) to match macOS Tahoe.
