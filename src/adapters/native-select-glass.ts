/**
 * Replaces Chromium/OS native `<select>` dropdown popups on desktop non-chat routes
 * with a lightweight macOS Tahoe Liquid Glass listbox popover, without mutating
 * React's own `<select>` element in the DOM.
 *
 * Skips touch/coarse-pointer devices so iOS Safari keeps its native wheel picker,
 * and skips `multiple` / `size > 1` listboxes and elements inside `[data-lg-overlay-root]`.
 */

const MENU_ATTR = 'data-lg-select-menu';
const OPTION_CLASS = 'lg-select-option';
const GROUP_LABEL_CLASS = 'lg-select-group-label';

function setNativeSelectValue(select: HTMLSelectElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
  if (setter) {
    setter.call(select, value);
  } else {
    select.value = value;
  }
  select.dispatchEvent(new Event('input', { bubbles: true }));
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

function isEligibleSelect(el: EventTarget | null): el is HTMLSelectElement {
  if (!(el instanceof HTMLSelectElement)) return false;
  if (el.disabled || el.multiple || el.size > 1) return false;
  if (el.closest('[data-lg-overlay-root], [data-lg-portal-slot]')) return false;
  if (el.options.length === 0) return false;
  return true;
}

function isDesktopFinePointer(): boolean {
  if (typeof window === 'undefined') return true;
  if (document.documentElement.getAttribute('data-lg-ios') === 'on') return false;
  if (typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

export function installNativeSelectGlass(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return () => undefined;
  }

  let activeSelect: HTMLSelectElement | null = null;
  let activeMenu: HTMLDivElement | null = null;
  let activeIndex = -1;
  let optionButtons: HTMLButtonElement[] = [];
  let detachMo: MutationObserver | null = null;

  const closeMenu = (restoreFocus = false) => {
    detachMo?.disconnect();
    detachMo = null;
    const prevSelect = activeSelect;
    if (activeMenu) {
      activeMenu.remove();
      activeMenu = null;
    }
    if (prevSelect) {
      prevSelect.removeAttribute('data-lg-select-open');
    }
    activeSelect = null;
    activeIndex = -1;
    optionButtons = [];
    if (restoreFocus && prevSelect?.isConnected) {
      prevSelect.focus({ preventScroll: true });
    }
  };

  const setActiveOption = (index: number, scrollIntoView = false) => {
    if (optionButtons.length === 0) return;
    const clamped = Math.max(0, Math.min(optionButtons.length - 1, index));
    if (activeIndex >= 0 && optionButtons[activeIndex]) {
      optionButtons[activeIndex].removeAttribute('data-active');
    }
    activeIndex = clamped;
    const btn = optionButtons[activeIndex];
    btn.setAttribute('data-active', 'true');
    if (scrollIntoView && typeof btn.scrollIntoView === 'function') {
      btn.scrollIntoView({ block: 'nearest' });
    }
  };

  const commitOption = (btn: HTMLButtonElement) => {
    const select = activeSelect;
    const value = btn.dataset.value ?? '';
    const disabled = btn.disabled;
    if (!select || disabled) return;
    const changed = select.value !== value;
    closeMenu(true);
    if (changed) {
      setNativeSelectValue(select, value);
    }
  };

  const positionMenu = (select: HTMLSelectElement, menu: HTMLDivElement) => {
    const rect = select.getBoundingClientRect();
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const gap = 6;
    const maxAllowed = 320;
    const spaceBelow = Math.max(80, vh - rect.bottom - 12 - gap);
    const spaceAbove = Math.max(80, rect.top - 12 - gap);
    const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxH = Math.min(maxAllowed, openUp ? spaceAbove : spaceBelow);

    const minW = Math.max(140, Math.round(rect.width));
    menu.style.minWidth = `${minW}px`;
    menu.style.maxWidth = `${Math.min(Math.max(minW, 380), vw - 24)}px`;
    menu.style.maxHeight = `${Math.round(maxH)}px`;

    const menuRect = menu.getBoundingClientRect();
    const actualW = menuRect.width || minW;
    let left = rect.left;
    if (left + actualW > vw - 12) {
      left = Math.max(12, vw - actualW - 12);
    }
    if (left < 12) left = 12;

    menu.style.left = `${Math.round(left)}px`;
    if (openUp) {
      menu.style.top = 'auto';
      menu.style.bottom = `${Math.round(vh - rect.top + gap)}px`;
      menu.dataset.side = 'top';
    } else {
      menu.style.bottom = 'auto';
      menu.style.top = `${Math.round(rect.bottom + gap)}px`;
      menu.dataset.side = 'bottom';
    }
  };

  const openMenu = (select: HTMLSelectElement) => {
    if (activeSelect === select && activeMenu) {
      closeMenu(true);
      return;
    }
    closeMenu(false);

    const menu = document.createElement('div');
    menu.setAttribute(MENU_ATTR, 'true');
    menu.setAttribute('data-glass-skip', '');
    menu.setAttribute('role', 'listbox');
    const ariaLabel = select.getAttribute('aria-label');
    if (ariaLabel) {
      menu.setAttribute('aria-label', ariaLabel);
    }

    const buttons: HTMLButtonElement[] = [];
    let selectedBtnIndex = -1;

    const appendOption = (opt: HTMLOptionElement, groupDisabled = false) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = OPTION_CLASS;
      btn.setAttribute('role', 'option');
      btn.dataset.value = opt.value;
      btn.textContent = (opt.textContent ?? opt.label ?? '').trim();
      btn.disabled = opt.disabled || groupDisabled;
      const isSelected = opt.value === select.value;
      btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      if (isSelected) {
        selectedBtnIndex = buttons.length;
      }
      btn.addEventListener('pointerenter', () => {
        const idx = buttons.indexOf(btn);
        if (idx >= 0) setActiveOption(idx, false);
      });
      btn.addEventListener('mousedown', (ev) => {
        // Prevent focus jump from blurring before click commits
        ev.preventDefault();
      });
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        commitOption(btn);
      });
      buttons.push(btn);
      menu.appendChild(btn);
    };

    for (const child of Array.from(select.children)) {
      if (child instanceof HTMLOptGroupElement) {
        if (child.label) {
          const groupLabel = document.createElement('div');
          groupLabel.className = GROUP_LABEL_CLASS;
          groupLabel.textContent = child.label;
          menu.appendChild(groupLabel);
        }
        for (const opt of Array.from(child.children)) {
          if (opt instanceof HTMLOptionElement) appendOption(opt, child.disabled);
        }
      } else if (child instanceof HTMLOptionElement) {
        appendOption(child);
      }
    }

    if (buttons.length === 0) return;

    activeSelect = select;
    activeMenu = menu;
    optionButtons = buttons;
    select.setAttribute('data-lg-select-open', 'true');
    document.body.appendChild(menu);
    positionMenu(select, menu);

    detachMo?.disconnect();
    detachMo = new MutationObserver(() => {
      if (activeSelect && !activeSelect.isConnected) {
        closeMenu(false);
      }
    });
    detachMo.observe(document.body, { childList: true, subtree: true });

    if (selectedBtnIndex >= 0) {
      setActiveOption(selectedBtnIndex, true);
    } else {
      const firstEnabled = buttons.findIndex((b) => !b.disabled);
      if (firstEnabled >= 0) setActiveOption(firstEnabled, true);
    }
  };

  const onMouseDown = (event: MouseEvent) => {
    if (event.button !== 0 || !isDesktopFinePointer()) return;
    if (event.target instanceof Node && activeMenu?.contains(event.target)) return;
    if (!isEligibleSelect(event.target)) return;
    event.preventDefault();
    event.target.focus({ preventScroll: true });
    openMenu(event.target);
  };

  const onPointerDownOutside = (event: PointerEvent) => {
    if (!activeMenu) return;
    const target = event.target;
    if (target instanceof Node && (activeMenu.contains(target) || activeSelect?.contains(target))) {
      return;
    }
    closeMenu(false);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (!isDesktopFinePointer()) return;

    if (activeMenu && activeSelect) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
        return;
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const dir = event.key === 'ArrowDown' ? 1 : -1;
        let next = activeIndex;
        for (let i = 0; i < optionButtons.length; i++) {
          next = (next + dir + optionButtons.length) % optionButtons.length;
          if (!optionButtons[next].disabled) break;
        }
        setActiveOption(next, true);
        return;
      }
      if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        const indices =
          event.key === 'Home'
            ? optionButtons.map((_, i) => i)
            : optionButtons.map((_, i) => optionButtons.length - 1 - i);
        const target = indices.find((i) => !optionButtons[i].disabled);
        if (target !== undefined) setActiveOption(target, true);
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        if (activeIndex >= 0 && optionButtons[activeIndex]) {
          commitOption(optionButtons[activeIndex]);
        }
        return;
      }
      if (event.key === 'Tab') {
        closeMenu(false);
      }
      return;
    }

    if (
      isEligibleSelect(event.target) &&
      (event.key === ' ' || event.key === 'Enter' || event.key === 'ArrowDown' || event.key === 'ArrowUp')
    ) {
      event.preventDefault();
      openMenu(event.target);
    }
  };

  const onScroll = (event: Event) => {
    if (!activeMenu) return;
    if (event.target instanceof Node && activeMenu.contains(event.target)) return;
    closeMenu(false);
  };

  const onResize = () => {
    if (activeMenu) closeMenu(false);
  };

  document.addEventListener('mousedown', onMouseDown, true);
  document.addEventListener('pointerdown', onPointerDownOutside, true);
  document.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('scroll', onScroll, true);
  window.addEventListener('resize', onResize, { passive: true });

  return () => {
    document.removeEventListener('mousedown', onMouseDown, true);
    document.removeEventListener('pointerdown', onPointerDownOutside, true);
    document.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', onResize);
    closeMenu(false);
  };
}
