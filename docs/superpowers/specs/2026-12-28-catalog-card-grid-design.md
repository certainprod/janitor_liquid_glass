# Catalog Character Card Row Uniformity — Short Design

**Date:** 2026-12-28  
**Scope:** Small focused change (`src/styles/site/catalog.css`, new lightweight adapter `src/adapters/card-tags-clamp.ts`, wiring in `src/shell/mount-shell.tsx`, unit tests).

## Intent & Why
Character card rows across JanitorAI (Home/Popular, Search, Profiles, My Characters) currently stretch to the tallest card in each row. Because user-generated descriptions range from 0 to 11+ lines (plus inline banner images) and tag lists range from 2 to 13+ tags, shorter cards end up with massive empty dark gaps (~200+ px) that make rows look broken.

## Goals, Non-Goals & Anti-Goals
- **Goals:**
  - Preserve the native vertical anatomy: **Title → Avatar (1:1) → Creator & Description → Divider → Tags → Tokens footer**.
  - Align every horizontal band (avatar, creator, divider, tags, footer) cleanly across all cards in a row.
  - Keep the text "hook" visible (3 lines of description) and rich tag visibility (up to 4 rows + `+N` counter pill).
  - Prevent inline description images/banners from inflating card height.
- **Non-Goals:**
  - Hover "peek" drawers/overlays (can be added later if desired, out of scope here).
  - Changing JanitorAI's column count or outer grid breakpoints.
- **Anti-Goals:**
  - Per-card `backdrop-filter` or heavy layout thrash during scrolling (must keep 60+ fps).
  - Breaking event-themed cards (`_wrapperHalloween_`, etc.) or blocked-character cards (`.pp-cc-wrapper:has(button)`).
  - Artificial `linear-gradient()` backgrounds (use `mask-image` for text fade, complying with `tests/design-system-invariants.test.ts`).

## Approaches Considered
1. **Elastic Portrait:** Fixed card height where `_avatarRatio_` expands vertically on short/empty cards to absorb leftover space. Eliminates all voids, but breaks horizontal alignment of avatars/text across a row.
2. **Strict Magazine Grid (Chosen):** Locked `1:1` avatars + fixed 3-line description slot + up to 4 rendered rows of tags with `+N` overflow pill + hidden inline description images. Keeps every row element aligned on a clean horizontal ruler while cutting worst-case row height from ~650px down to ~470px.
3. **Compact Base + Hover Peek:** Adds an expanding glass sheet on hover to show full text/tags. More complex with tag clicks, spotlight, and touch devices.

The user tested all modes in the interactive playground and selected **Approach 2 (Strict Magazine Grid)** with **3 lines of text**, **4 rows of tags**, and **hidden description images**.

## Key Design Decisions
- **Avatar:** Locked `aspect-ratio: 1 / 1` across all cards (`_avatarRatio_`).
- **Description (`.pp-cc-description`):**
  - Inline media (`img`, `picture`, `figure`, `video`, `iframe`) hidden inside card descriptions (`display: none !important`).
  - Clamped to **3 lines** (`-webkit-line-clamp: 3`) with a fixed `min-height` equal to 3 lines (`calc(3 * 1.42 * 12px)`) so the divider and tag block start on the exact same horizontal line across the entire row.
  - Soft bottom `mask-image` fade applied only when text actually overflows (`[data-lg-desc-clipped="true"]`).
  - Empty descriptions (`[data-lg-desc-empty="true"]`) render a subtle muted italic placeholder via `::before` — **my call:** `No description` (matches JanitorAI's English UI alongside `tokens` / `Limitless`; easily changed if Russian is preferred).
- **Tags (`.pp-cc-tags` / `.chakra-wrap__list`):**
  - Lightweight DOM adapter (`src/adapters/card-tags-clamp.ts`) measures actual rendered tag rows via `offsetTop` (handling variable card widths and tag lengths accurately), hides tags beyond **4 rows**, and appends a compact blue-tinted glass `+N` pill (`[data-lg-tag-more="true"]`) on row 4.
  - Re-clamps cleanly on `MutationObserver` (new cards/pagination/route changes) and debounced window `resize`, disconnecting cleanly on unmount.
- **Footer (`_tokensBox_`):** Remains pinned at the bottom with thin top border; blocked cards (`:has(button)`) keep their static footer flow above the action button.

## Left to the Builder
- Exact DOM selectors for `.pp-cc-description` wrapper vs inner text node on live JanitorAI (verify in Chrome DevTools / existing CSS).
- Debounce timing and batching of `offsetTop` reads before DOM writes in `card-tags-clamp.ts` to avoid layout thrashing.
- Unit tests in `tests/card-tags-clamp.test.ts` covering 1–4 rows, overflow `+N` calculation, empty/clipped description detection, and cleanup.
