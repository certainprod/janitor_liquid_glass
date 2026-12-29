export const SLOT_ATTR = 'data-lg-portal-slot';
export const REPLACED_ATTR = 'data-lg-replaced';
export const REPLACED_SELECT_ATTR = 'data-lg-replaced-select';
export const REPLACED_SWITCH_ATTR = 'data-lg-replaced-switch';

export interface CreateSlotOptions {
  /** Mark slot with `data-glass-skip` so popup surfaces do not magnify the trigger itself. */
  glassSkip?: boolean;
}

/**
 * Inserts a fresh portal container right after `anchor`, removing any stale
 * consecutive slots of the same `kind` left behind by a previous mount/reload.
 */
export function createSlotAfter(
  anchor: HTMLElement,
  kind: string,
  options?: CreateSlotOptions,
): HTMLDivElement {
  let next = anchor.nextElementSibling;
  while (next instanceof HTMLDivElement && next.getAttribute(SLOT_ATTR) === kind) {
    const stale = next;
    next = next.nextElementSibling;
    stale.remove();
  }
  const slot = document.createElement('div');
  slot.setAttribute(SLOT_ATTR, kind);
  if (options?.glassSkip) {
    slot.setAttribute('data-glass-skip', '');
  }
  anchor.insertAdjacentElement('afterend', slot);
  return slot;
}

export function setNativeInputValue(input: HTMLInputElement, value: number): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (setter) {
    setter.call(input, String(value));
  } else {
    input.value = String(value);
  }
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

export function setNativeSelectValue(select: HTMLSelectElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
  if (setter) {
    setter.call(select, value);
  } else {
    select.value = value;
  }
  select.dispatchEvent(new Event('input', { bubbles: true }));
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

const ACTIVE_CLASS_RE =
  /(?:^|[^a-z])(?:active|selected|checked)(?:$|[^a-z])|(?:Active|Selected|Checked)(?:$|[^a-z])/;

const CSS_COLOR4_RE = /rgba?\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)/;
const CSS_COLOR_LEGACY_RE = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/;

export function parseColorLuminanceAlpha(bg: string): number {
  const m = bg.match(CSS_COLOR_LEGACY_RE) ?? bg.match(CSS_COLOR4_RE);
  if (!m) return 0;
  const lum = (Number(m[1]) + Number(m[2]) + Number(m[3])) / 3;
  let a = 1;
  if (m[4] !== undefined) {
    a = m[4].endsWith('%') ? Number(m[4].slice(0, -1)) / 100 : Number(m[4]);
  }
  return Number.isFinite(lum) && Number.isFinite(a) ? lum * a : 0;
}

export function isOptionActive(el: HTMLElement, siblings: HTMLElement[]): boolean {
  if (
    el.getAttribute('aria-selected') === 'true' ||
    el.getAttribute('aria-pressed') === 'true' ||
    el.getAttribute('aria-checked') === 'true' ||
    el.getAttribute('aria-current') === 'page' ||
    el.getAttribute('aria-current') === 'true' ||
    el.getAttribute('data-state') === 'checked' ||
    el.getAttribute('data-state') === 'active' ||
    el.getAttribute('data-active') === 'true'
  ) {
    return true;
  }
  const radio = el.querySelector<HTMLInputElement>('input[type="radio"]');
  if (radio?.checked) return true;

  const cls = typeof el.className === 'string' ? el.className : '';
  if (ACTIVE_CLASS_RE.test(cls)) return true;

  // Fallback for CSS-module segmented buttons where active pill has a lighter background
  if (siblings.length >= 2) {
    const scores = siblings.map((node) => parseColorLuminanceAlpha(getComputedStyle(node).backgroundColor));
    const idx = siblings.indexOf(el);
    const max = Math.max(...scores);
    const min = Math.min(...scores);
    if (idx >= 0 && max - min > 8 && scores[idx] === max) {
      return true;
    }
  }
  return false;
}

/**
 * Clicks a native option element cleanly. For `<label>` wrappers around a
 * `<input type="radio">`, clicks the radio directly so React's `onChange`
 * fires once without double-dispatching.
 */
export function triggerNativeOption(el: HTMLElement): void {
  const radio =
    el instanceof HTMLInputElement && el.type === 'radio'
      ? el
      : el.querySelector<HTMLInputElement>('input[type="radio"]');
  if (radio) {
    radio.click();
    return;
  }
  el.click();
}

export function isInsideBridgeOverlay(node: Node | null): boolean {
  if (!node) return false;
  const el = node instanceof Element ? node : node.parentElement;
  return Boolean(
    el?.closest(
      `[${SLOT_ATTR}], [data-lg-site-switch-slot], [data-lg-site-backdrop-layer], [data-glass-popup], [data-lg-overlay-root]`,
    ),
  );
}
