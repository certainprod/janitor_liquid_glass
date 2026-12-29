# Card Image-Only Descriptions & Profile Card CSS Isolation

**Date:** 2026-12-29  
**Status:** Approved

## Intent & Why
1. Character cards whose `.pp-cc-description` contains only an inline banner image (`<img>` with empty `textContent`) were showing `"No description"` because `catalog.css` hid all `img` elements and `card-tags-clamp.ts` only checked `textContent.trim().length`.
2. Character cards on `/profiles/*` with custom creator CSS (`<style id="profile-css-0">`) collided with partial Liquid Glass overrides, causing overlapping titles (`position: absolute`), grayscale avatars, stretched aspect ratios (`::before { padding-bottom }`), giant dark description boxes (`height: 112px; background: #101010`), displaced ribbons (`top: 42px`, missing SVGs, injected `+`), and missing token counts (`display: none`).

## Goals / Non-Goals
- **Goals:**
  - Render image-only card descriptions as a compact mini-banner fitting the standard 3-line description slot (`~51px`) with `object-fit: cover` and `border-radius: 10px`, without showing `"No description"`.
  - Keep image+text card descriptions text-only (hiding the inline image so text starts on line 1).
  - Fully isolate `.pp-cc-wrapper` card geometry on `/profiles/*` from creator profile CSS so every card renders cleanly in unified Liquid Glass.
- **Non-Goals:**
  - Do not touch creator page backgrounds (`.pp-page-background`) or profile header customization beyond existing rules.

## Approaches Considered
1. **Profiles:** Unified Liquid Glass card isolation everywhere (picked) vs. disabling card styling on custom-CSS profiles (rejected: visual inconsistency).
2. **Image-only descriptions:** Compact mini-banner in the 3-line description slot (picked) vs. hiding images and giving space to tags (rejected: hides creator banner previews).

## Implementation Summary
- `src/adapters/card-tags-clamp.ts`: Add `data-lg-desc-media="true"` when `!hasText && hasMedia` (`img, picture, video`), skip `data-lg-desc-empty`, keep default 3-line slot budget, and clean up `data-lg-desc-media` on dispose.
- `src/styles/site/catalog.css`:
  - Scope media hiding in `.pp-cc-description` to `:not([data-lg-desc-media="true"])` and add compact mini-banner rules for `[data-lg-desc-media="true"]`.
  - Normalize `.pp-cc-name`, `[class*="_avatarRatio_"]::before`, `.pp-cc-avatar` (+ `img`), `[class*="_descriptionBox_"]`, `.pp-cc-description`, `.pp-cc-ribbon` / `.pp-cc-ribbon-wrap` / chat counters, and `.pp-cc-tokens-count` against creator `!important` overrides.
- `tests/card-tags-clamp.test.ts`: Add unit tests for image-only, image+text, truly empty descriptions, and cleanup.
