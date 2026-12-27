import { afterEach, describe, expect, it, vi } from 'vitest';
import { installNativeSelectGlass } from '@/adapters/native-select-glass';

describe('installNativeSelectGlass', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('data-lg-ios');
  });

  function mountSelect(): HTMLSelectElement {
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Template');
    for (const [value, label] of [
      ['basic', 'Basic Template'],
      ['lore', 'Dynamic Lore Book'],
      ['time', 'Time-based Scenario'],
    ]) {
      const opt = document.createElement('option');
      opt.value = value;
      opt.textContent = label;
      select.appendChild(opt);
    }
    select.value = 'basic';
    document.body.appendChild(select);
    return select;
  }

  it('opens a custom glass listbox on mousedown and updates select value with change event', () => {
    const stop = installNativeSelectGlass();
    const select = mountSelect();
    const onChange = vi.fn();
    select.addEventListener('change', onChange);

    select.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true, cancelable: true }));

    const menu = document.querySelector<HTMLDivElement>('[data-lg-select-menu="true"]');
    expect(menu).not.toBeNull();
    expect(select.getAttribute('data-lg-select-open')).toBe('true');

    const options = menu!.querySelectorAll<HTMLButtonElement>('button[role="option"]');
    expect(options).toHaveLength(3);
    expect(options[0].getAttribute('aria-selected')).toBe('true');

    options[1].click();

    expect(select.value).toBe('lore');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-lg-select-menu="true"]')).toBeNull();
    stop();
  });

  it('closes on Escape and cleans up active menu on dispose', () => {
    const stop = installNativeSelectGlass();
    const select = mountSelect();

    select.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true, cancelable: true }));
    expect(document.querySelector('[data-lg-select-menu="true"]')).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(document.querySelector('[data-lg-select-menu="true"]')).toBeNull();

    select.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true, cancelable: true }));
    expect(document.querySelector('[data-lg-select-menu="true"]')).not.toBeNull();
    stop();
    expect(document.querySelector('[data-lg-select-menu="true"]')).toBeNull();
  });

  it('leaves native picker untouched on iOS', () => {
    document.documentElement.setAttribute('data-lg-ios', 'on');
    const stop = installNativeSelectGlass();
    const select = mountSelect();

    const ev = new MouseEvent('mousedown', { button: 0, bubbles: true, cancelable: true });
    select.dispatchEvent(ev);

    expect(ev.defaultPrevented).toBe(false);
    expect(document.querySelector('[data-lg-select-menu="true"]')).toBeNull();
    stop();
  });
});
