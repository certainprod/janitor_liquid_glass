# Catalog Character Card Row Uniformity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enforce a uniform Strict Magazine Grid layout on all JanitorAI character cards (1:1 avatar, fixed 3-line description slot with hidden inline media and empty placeholder, up to 4 rendered tag rows with a `+N` overflow pill).

**Architecture:** `src/styles/site/catalog.css` locks card slot geometry (1:1 avatar, fixed 3-line description height, hidden inline media/HRs, soft `mask-image` fade for `[data-lg-desc-clipped="true"]`, muted `No description` placeholder for `[data-lg-desc-empty="true"]`, and blue glass pill styling for `[data-lg-tag-more="true"]`). A lightweight DOM adapter `src/adapters/card-tags-clamp.ts`, wired into `src/shell/mount-shell.tsx` on non-chat routes, measures actual rendered tag rows via `offsetTop`, hides tags past row 4 while appending a `+N` `<li>` pill, and marks empty/clipped descriptions.

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "src/shell/mount-shell.tsx"
        MS[mountJanitorLiquidGlass] -->|non-chat routes| CTC[installCardTagsClamp]
    end
    subgraph "src/adapters/card-tags-clamp.ts"
        CTC --> MO[MutationObserver + Resize]
        MO --> RAF[rAF Batch Pass]
        RAF --> DESC[Mark data-lg-desc-empty / clipped]
        RAF --> TAGS[Measure offsetTop -> Clamp 4 rows + +N pill]
    end
    subgraph "src/styles/site/catalog.css"
        DESC --> CSS[Fixed 3-line slot + mask fade + placeholder]
        TAGS --> CSS2[Hide data-lg-tag-hidden + style +N pill]
    end
```

**Tech Stack:** TypeScript, CSS (Tailwind v4 / vanilla CSS), Vitest (`jsdom`), Chrome DevTools MCP for live visual verification.

**Spec:** [2026-12-28-catalog-card-grid-design.md](file:///c:/Users/user/.gemini/antigravity/scratch/janitorai-liquid-glass/docs/superpowers/specs/2026-12-28-catalog-card-grid-design.md)

## Global Constraints
- Never edit `src/components/liquid-glass/`.
- No artificial `linear-gradient()` in `background` / `background-image` (`mask-image: linear-gradient(...)` is allowed).
- No per-card `backdrop-filter` on `.pp-cc-wrapper`.
- Preserve event-themed card palettes (`_wrapperHalloween_`, etc.) and blocked-card button flow (`.pp-cc-wrapper:has(button)`).
- Must pass `npm run typecheck`, `npm test` (including `tests/design-system-invariants.test.ts`), and `npm run build:chrome`.

## Review Focus
- Empty descriptions containing whitespace or an empty `<p></p>` child must be detected as empty (`data-lg-desc-empty="true"`).
- Cards with `<= 4` rendered tag rows must NOT show a `+N` pill and must restore previously hidden tags on window widen.
- Cards with `> 4` rendered tag rows must keep the `+N` pill on row 4 (never wrapping to row 5) and display the exact hidden count.
- Re-running clamp on an already-clamped card must be idempotent (no duplicate `+N` pills or MutationObserver infinite loops).
- Disposing the adapter must remove injected `+N` pills, restore `data-lg-tag-hidden` attributes, and disconnect observers/listeners.

---

### Task 1: Build `src/adapters/card-tags-clamp.ts` + Unit Tests

**Files:**
- Create: `src/adapters/card-tags-clamp.ts`
- Create: `tests/card-tags-clamp.test.ts`

**Interfaces:**
- Produces:
  - `export const MAX_CARD_TAG_ROWS = 4;`
  - `export function clampCardTagList(list: HTMLElement, maxRows?: number): number` (returns number of hidden tags)
  - `export function syncCardDescriptionState(desc: HTMLElement): void`
  - `export function installCardTagsClamp(): () => void`

- [ ] **Step 1: Write failing unit tests in `tests/card-tags-clamp.test.ts`**
  Cover:
  1. Tag list with `<= 4` rows leaves all tags visible and inserts no `[data-lg-tag-more]` pill.
  2. Tag list with 6 rows hides overflow tags via `data-lg-tag-hidden="true"` and appends one `[data-lg-tag-more="true"]` pill with exact `+N` text on row 4.
  3. Re-running `clampCardTagList` after container widens (fewer rows) restores hidden tags and removes `+N`.
  4. `syncCardDescriptionState` marks whitespace-only or `<p></p>` descriptions with `data-lg-desc-empty="true"`, and marks overflowing descriptions (`scrollHeight > clientHeight + 2`) with `data-lg-desc-clipped="true"`.
  5. `installCardTagsClamp()` processes existing cards, ignores mutations caused by its own `[data-lg-tag-more]` pill, and cleans up all attributes/pills on dispose.

- [ ] **Step 2: Run `npx vitest run tests/card-tags-clamp.test.ts` to verify failure**

- [ ] **Step 3: Implement `src/adapters/card-tags-clamp.ts`**
  Use `offsetTop` row clustering (`Math.abs(top - prev) <= 3`), ignore overlay/ghost/self-injected nodes in `MutationObserver`, batch via `requestAnimationFrame`, and debounce `resize` (`120ms`).

- [ ] **Step 4: Run `npx vitest run tests/card-tags-clamp.test.ts` to verify pass**

---

### Task 2: Style Strict Magazine Grid in `src/styles/site/catalog.css`

**Files:**
- Modify: `src/styles/site/catalog.css`

**Interfaces:**
- Consumes DOM attributes from Task 1: `[data-lg-desc-empty="true"]`, `[data-lg-desc-clipped="true"]`, `[data-lg-tag-hidden="true"]`, `[data-lg-tag-more="true"]`.

- [ ] **Step 1: Update `.pp-cc-wrapper` rules in `src/styles/site/catalog.css`**
  - Lock `_avatarRatio_` to `aspect-ratio: 1 / 1 !important`.
  - Constrain `.pp-cc-description` to fixed 3-line height (`--lg-card-desc-lh: 1.42; min-height: calc(3 * 12px * 1.42); max-height: calc(3 * 12px * 1.42); overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3;`) and tighten nested `p, h1-h6, blockquote, ul, ol` margins/font-sizes so multi-paragraph markdown never breaks the 3-line budget.
  - Hide inline media & horizontal rules inside `.pp-cc-description` (`img, picture, figure, video, iframe, hr { display: none !important; }`).
  - Add soft bottom `mask-image: linear-gradient(to bottom, #000 66%, transparent 100%)` on `.pp-cc-description[data-lg-desc-clipped="true"]`.
  - Add subtle muted italic placeholder `content: "No description"` on `.pp-cc-description[data-lg-desc-empty="true"]::before`.
  - Hide `[data-lg-tag-hidden="true"]` (`display: none !important`) and style `[data-lg-tag-more="true"]` as a blue-tinted Tahoe glass pill (`tabular-nums`).

- [ ] **Step 2: Run `npx vitest run tests/design-system-invariants.test.ts`**
  Expected: PASS (0 invariant violations).

---

### Task 3: Wire `installCardTagsClamp` in `src/shell/mount-shell.tsx`

**Files:**
- Modify: `src/shell/mount-shell.tsx`

**Interfaces:**
- Consumes: `installCardTagsClamp` from `@/adapters/card-tags-clamp`.

- [ ] **Step 1: Import and manage `stopCardTagsClamp` in `src/shell/mount-shell.tsx`**
  - Mount alongside `installTagColorBridge()` on non-chat routes (`catalog`, `profile`, `my_characters`, `my_chats`, etc.).
  - Stop on `chat` route and in `unmountOverlay()`.

- [ ] **Step 2: Run `npm run typecheck && npm test && npm run build:chrome`**
  Expected: 0 TS errors, all tests pass, Chrome MV3 build succeeds.

---

### Task 4: Live Chrome Visual & DOM Verification (`/browser-testing`)

**Files:**
- None (live verification on `https://janitorai.com/` via Chrome DevTools MCP).

- [ ] **Step 1: Reload extension (`magiclbpkiflmnijjogenhgmhfmgokdc`) and reload `https://janitorai.com/`**
- [ ] **Step 2: Run DOM audit via `evaluate_script`**
  Verify:
  - Row height dropped from ~637–663px to ~450–490px.
  - All `.pp-cc-description` boxes in a row share the exact same height (~51px).
  - Empty descriptions have `data-lg-desc-empty="true"`.
  - Clamped tag lists have `<= 4` rendered rows and `+N` pill on row 4.
  - Zero `nestedBlurs` and zero horizontal overflow.
- [ ] **Step 3: Capture screenshot via `take_screenshot` and inspect visually**
  Verify alignment, readability, contrast, and polish across desktop viewport.
