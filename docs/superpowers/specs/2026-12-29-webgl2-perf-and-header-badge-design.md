# WebGL2 Render Optimization & Chat Header Badge Fix

## Intent & Why
- **Freeze/lag fix:** User reports severe browser lag specifically when interacting with **switches (`Switch`), range sliders (`RangeSlider`), and accordions**.
- **Goal:** Eliminate interactive freezes while **preserving all Liquid Glass WebGL2 animations, physics, and assets**.
- **Header bug:** On the chat `Customize` tab, JanitorAI's unsaved-changes counter (`_headerRight_` → `_headerStatusCount_` `1` + `_headerStatusDot_`) sits with `position: absolute` on the right edge of the panel header, overlapping the right edge of the `Customize` pill because `_headerCenter_` is styled with `justify-content: flex-end; padding: 0 !important`.

## Goals / Non-Goals / Anti-Goals
- **Goals:**
  - Smooth 60+ fps dragging on `RangeSlider`, toggling on `Switch`, and expanding/collapsing accordions without changing visual appearance or spring physics.
  - Reduce unnecessary GPU texture reallocations, empty-layer uploads, synchronous `getComputedStyle` flushes, and hidden `0×0` control views.
  - Prevent `_headerRight_` (unsaved-changes badge) from overlapping the `Customize` tab pill.
- **Non-Goals:**
  - Removing WebGL2 refraction, disabling spring animations, or replacing `Switch`/`RangeSlider` with static CSS clones.
  - Refactoring unrelated routes or changing `engine.ts` shader math.
- **Anti-Goals:**
  - Editing shader constants or altering the rendered appearance of Liquid Glass controls.
  - Adding nested `backdrop-filter` or breaking `tests/design-system-invariants.test.ts`.

## Constraints
- `src/components/liquid-glass/` is normally kept verbatim (only minimal surgical patches allowed). Any edit inside `controls/glass/runtime.ts` and `controls/glass/useGlassCanvas.ts` must stay strictly limited to hot-path GPU/DOM overhead without altering GLSL or physics.
- Existing tests (`npm run typecheck`, `npm test`, `npm run build:chrome`) must pass.

## Approaches Considered
1. **Surgical WebGL2 hot-path patch + hidden-view cleanup + compositor accordions (Selected):**
   Keep all WebGL2 animations and assets; fix the exact bottlenecks in `runtime.ts`, `useGlassCanvas.ts`, `details-animator.ts`, and `NativeControlsBridge.tsx` (plus `_headerRight_` in `chat-skin.css`). Smallest diff with highest real-world FPS gain.
2. **External-only changes (don't touch `src/components/liquid-glass/`):**
   Leaves `texImage2D` reallocation, empty `fg` texture uploads, and per-frame `getComputedStyle` intact during slider drags — won't eliminate the core slider/switch freezes.
3. **Hybrid CSS-at-rest / WebGL2-on-interaction:**
   Duplicates every control's visuals in CSS and risks pixel/animation drift — violates the goal of keeping Liquid Glass assets as-is.

## Planned Changes
1. **`src/components/liquid-glass/controls/glass/runtime.ts`**
   - Track texture dimensions (`bgW/bgH`, `fgW/fgH`) on each `View` and use `gl.texSubImage2D` instead of `gl.texImage2D` when dimensions are unchanged (eliminates per-frame GPU texture reallocation).
   - Skip clearing/uploading `fgTex` when the control draws nothing to `fg` (`fgDrawn` / `spec.hasForeground`, defaulting cleanly for `Switch` and `RangeSlider` which ignore `_fg`).
   - Cache `--glass-surface` and only re-read via `getComputedStyle` when the theme changes or the view has never read it (not on every React re-render during drag).
   - Skip `spec.step` / redraw work on invisible (`!v.visible` or `0×0` detached/hidden) views; coalesce `pointermove` relight work so only visible `cursorLight` views near/dirty update when the aim actually changes (already guarded by `aimLight`, plus skip hidden `0×0` views).
2. **`src/components/liquid-glass/controls/glass/useGlassCanvas.ts`**
   - Avoid marking `v.dirty` as a full CSS-refresh (`refresh`) on every value-only React re-render; keep `invalidate()` lightweight so dragging a slider redraws canvas geometry without forcing `getComputedStyle`.
3. **`src/adapters/details-animator.ts`**
   - Replace `filter: blur(2px) -> blur(0px)` inside `animateContent()` with pure compositor `opacity` + subtle `transform` (matching `runSectionAnim`, keeping the same easing/duration feel without repaint/blur stalls).
   - Guard/avoid unnecessary `height` thrashing where a compositor transform suffices, or keep spring height isolated with `contain: layout style` during transition and clean up immediately on finish.
4. **`src/shell/NativeControlsBridge.tsx`**
   - Avoid mounting or keeping active `Switch` / `RangeSlider` portals when their native ancestor is inside a hidden (`display: none` / `0×0`) tab container, or pause/unmount them when tabs switch so chat doesn't keep 11 idle `0×0` WebGL2 views around.
5. **`src/styles/chat-skin.css`**
   - Move `[class*="_headerRight_"]` in chat settings panels into normal flex flow (`position: static; flex: 0 0 auto; height: auto;`) with a clean gap after `_headerCenter_` so JanitorAI's unsaved-changes count (`1` + dot) sits cleanly to the right of the `Settings | Memory | Customize` capsule instead of overlapping `Customize`.

## Verification Plan
- `npm run typecheck`
- `npm test` (including `tests/design-system-invariants.test.ts` and `tests/native-controls-bridge.test.tsx`)
- `npm run build:chrome`
- Live Chrome verification on `janitorai.com/chats/...`:
  - Switch to `Customize` with an unsaved change → verify `1` + pink dot no longer overlaps `Customize`.
  - Toggle switches, drag sliders, and open/close accordions while measuring frame smoothness / canvas count / console errors via DevTools MCP.
