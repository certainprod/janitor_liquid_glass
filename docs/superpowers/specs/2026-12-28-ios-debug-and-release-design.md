# iOS Debug Workflow, Mobile UI Polish & Stay OTA Release (`v0.1.5`)

## Intent & Why
Make updating JanitorAI Liquid Glass on iOS Safari (via Stay) completely effortless — one-tap updates directly from iPhone over mobile internet without a PC or LAN Wi-Fi — while giving us a fast, reliable desktop debugging loop for iOS layout issues before cutting each release.

## Goals
1. **Fast Desktop iOS Debugging (Combo):**
   - Primary fast loop: Chrome DevTools iPhone emulation (`390×844`, touch, iOS User-Agent) against the already-authenticated `janitorai.com` session.
   - Final Safari-engine check: reusable `scripts/preview-webkit-ios.mjs` using Playwright WebKit (`iPhone 15 Pro` profile) that injects `.output/userscript/janitorai-liquid-glass.user.js` to catch WebKit-specific rendering issues before release.
2. **Fix Mobile iOS UI Regressions Seen on iPhone:**
   - **`SettingsDrawer` (iOS userscript sheet):** keep the sheet above the floating bottom tab bar (`z-index` + bottom safe-area clearance), make the 5-option `Wallpaper` segmented control fit cleanly on `375–390px` screens without horizontal clipping, and show the current version pill (`v0.1.5`) in the drawer header so the installed build is visible at a glance.
   - **2-column mobile catalog cards:** verify and fix `.lg-tag-more-pill` color on mobile and ensure dynamic description/tag line budgets stay balanced on narrow `~165px` mobile cards.
3. **Zero-Headache Stay OTA Updates (No PC / No Wi-Fi):**
   - Bump `package.json` version to `0.1.5` (`0.1.5 > 0.1.4.1798488074`, cleanly superseding the old LAN timestamp build and fixing Stay's version text overlap).
   - Commit all pending fixes (`character-skin.css`, `tag-colors.ts`, `catalog.css`, mobile polish, `serve-userscript.mjs` safety fix), push `main` and tag `v0.1.5` so `.github/workflows/release.yml` automatically tests, builds, and publishes `janitorai-liquid-glass.user.js` + `version.json` to GitHub Releases.
   - One-time reinstall/update in Stay from `https://github.com/certainprod/janitor_liquid_glass/releases/latest/download/janitorai-liquid-glass.user.js` permanently moves `@updateURL` / `@downloadURL` off the LAN IP onto GitHub Releases.

## Non-Goals
- Native Xcode / App Store Safari Web Extension packaging (`.github/workflows/build-safari-ios.yml` is untouched).
- Replacing `SettingsDrawer` with the desktop `src/entrypoints/popup/` bundle.

## Approaches Considered
1. **Chrome DevTools iPhone emulation only → GitHub Release `v0.1.5`:** fastest, zero Cloudflare/login friction, but Blink engine can miss rare WebKit CSS quirks.
2. **Playwright WebKit only → GitHub Release `v0.1.5`:** authentic WebKit rendering, but slower iteration due to separate session / login.
3. **Combo (Picked): Chrome DevTools iPhone emulation + final Playwright WebKit verification → GitHub Release `v0.1.5`:** combines instant iteration in the logged-in Chrome tab with a real WebKit check before publishing the GitHub Release.

## Safety Hardening (`serve-userscript.mjs`)
- Prevent `vite.userscript.config.ts` / `serve-userscript.mjs` from wiping `.output/userscript/janitorai-liquid-glass.user.js` when a rebuild fails (only replace bundle on success, or skip initial build if a fresh bundle already exists).
