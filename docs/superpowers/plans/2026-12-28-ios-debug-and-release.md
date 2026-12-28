# iOS Debug Workflow, Mobile Verification & Stay OTA Release (`v0.1.5`) Plan

> **For agentic workers:** Executing inline (`superpowers:executing-plans`) per user policy.

**Goal:** Give the project a reliable desktop iOS debugging workflow (Chrome iPhone emulation + Playwright WebKit), fix any mobile UI issues uncovered, harden `serve-userscript.mjs` against empty-dir wipes, and publish `v0.1.5` via GitHub Releases so Stay updates OTA from iPhone without a PC or Wi-Fi.

**Architecture:**
- Fast loop uses Chrome DevTools mobile emulation (`390×844`, touch, iPhone UA) on the live authenticated `janitorai.com` tab.
- Final Safari-engine verification uses a standalone `scripts/preview-webkit-ios.mjs` script powered by Playwright WebKit (`devices['iPhone 15 Pro']`) that injects `.output/userscript/janitorai-liquid-glass.user.js`.
- Production delivery bumps `package.json` to `0.1.5` (`0.1.5 > 0.1.4.1798488074`) and pushes tag `v0.1.5`, triggering `.github/workflows/release.yml` to publish `janitorai-liquid-glass.user.js` + `version.json` to GitHub Releases.

**Tech Stack:** WXT `0.19.29`, Vite `6/8`, Playwright `1.66.1` (WebKit), Vitest `3.2.7`, GitHub Actions.

**Spec:** [2026-12-28-ios-debug-and-release-design.md](file:///c:/Users/user/.gemini/antigravity/scratch/janitorai-liquid-glass/docs/superpowers/specs/2026-12-28-ios-debug-and-release-design.md)

---

### Task 1: Verify Mobile iOS Layout in Chrome DevTools iPhone Emulation
- Emulate `390×844` iPhone viewport + iOS UA on `https://janitorai.com/` in Chrome DevTools.
- Check 2-column catalog cards (`card-tags-clamp`, `.lg-tag-more-pill`, description height), floating top header, floating bottom tab bar (`nav.pp-mnb-wrapper` `z-index` vs `.lg-floating-dock`), and `SettingsDrawer` (`Site backdrop` compact labels on `390px`).
- Fix any CSS/layout issue found in `src/styles/overlay.css` or `src/styles/mobile-skin.css`.

### Task 2: Add Playwright WebKit iPhone Preview Script (`scripts/preview-webkit-ios.mjs`)
- Create `scripts/preview-webkit-ios.mjs` + `npm run preview:ios` script in `package.json`.
- Launches Playwright `webkit` with `devices['iPhone 15 Pro']`, injects `.output/userscript/janitorai-liquid-glass.user.js` via `addInitScript` on `janitorai.com`, opens the target URL (default `https://janitorai.com/`), and supports `--screenshot <path>` for headless verification.

### Task 3: Harden `scripts/serve-userscript.mjs`
- Prevent a failed `npm run build:userscript` (e.g. Windows `esbuild spawn EPERM`) from wiping `.output/userscript/janitorai-liquid-glass.user.js`: back up the previous bundle in memory before rebuilding and restore it on failure.

### Task 4: Run Playwright WebKit Verification & Full Test Suite
- Run `npm run typecheck`, `npm test`, and `npm run build:all`.
- Run `node scripts/preview-webkit-ios.mjs --screenshot ...` to verify real WebKit rendering and inspect the screenshot.

### Task 5: Release `v0.1.5` to GitHub Releases for Stay OTA
- Bump `package.json` version `"0.1.4"` → `"0.1.5"`, update `GEMINI.md` if needed.
- Rebuild all targets (`npm run build:all` + `npm run zip:firefox` + `.xpi`).
- Commit all changes cleanly, create tag `v0.1.5`, and push `origin main --tags` so `.github/workflows/release.yml` publishes the GitHub Release.
- Give the user the one-time Stay install/update URL + clear Safari cache-refresh instructions so Stay runs `v0.1.5` immediately.
