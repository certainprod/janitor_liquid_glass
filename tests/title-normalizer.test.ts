// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTitleNormalizer, normalizeBotTitle } from '@/adapters/title-normalizer';

describe('normalizeBotTitle', () => {
  it('normalizes shouting ALL CAPS titles while preserving acronyms, Roman numerals, and bracketed tags', () => {
    expect(normalizeBotTitle('ONLY COMMONER IN THE ROYAL ACADEMY')).toBe(
      'Only Commoner in the Royal Academy',
    );
    expect(normalizeBotTitle('THE BOSS IS AN AI CEO III [MLM]')).toBe(
      'The Boss is an AI CEO III [MLM]',
    );
    expect(normalizeBotTitle('LYUSYA "CRYBABY" KOVALYOVA | 22 | Militia Cadet • TEARFUL [C03|SCENE]')).toBe(
      'Lyusya "Crybaby" Kovalyova | 22 | Militia Cadet • Tearful [C03|SCENE]',
    );
    expect(normalizeBotTitle('MY COLD CEO HUSBAND (ANYPOV) [NSFW]')).toBe(
      'My Cold CEO Husband (ANYPOV) [NSFW]',
    );
    expect(normalizeBotTitle("YOUR BEST FRIEND'S OLDER BROTHER | I'M SORRY")).toBe(
      "Your Best Friend's Older Brother | I'm Sorry",
    );
  });

  it('leaves normal mixed-case titles, short acronyms, and non-Latin titles untouched', () => {
    expect(normalizeBotTitle('Amaya Salazar')).toBe('Amaya Salazar');
    expect(normalizeBotTitle('Kurosawa Reina [WLW] Your stalker...')).toBe(
      'Kurosawa Reina [WLW] Your stalker...',
    );
    expect(normalizeBotTitle('Blood, Oil and Anarchy | Aftermath | TTA')).toBe(
      'Blood, Oil and Anarchy | Aftermath | TTA',
    );
    expect(normalizeBotTitle('AI')).toBe('AI');
    expect(normalizeBotTitle('CEO')).toBe('CEO');
    expect(normalizeBotTitle('Кандзаки Аямэ')).toBe('Кандзаки Аямэ');
    expect(normalizeBotTitle('КАНДЗАКИ АЯМЭ')).toBe('КАНДЗАКИ АЯМЭ');
    expect(normalizeBotTitle('愛 Ayami San 死')).toBe('愛 Ayami San 死');
  });
});

describe('installTitleNormalizer', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 1;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('mutates only leaf text nodes on card titles and restores originals losslessly on dispose', () => {
    const card = document.createElement('div');
    card.className = 'pp-cc-wrapper';
    const title = document.createElement('div');
    title.className = 'pp-cc-name';
    const textNode = document.createTextNode('YOUR COLD CEO ROOMMATE [WLW]');
    title.appendChild(textNode);
    card.appendChild(title);
    document.body.appendChild(card);

    const dispose = installTitleNormalizer();

    expect(title.firstChild).toBe(textNode);
    expect(textNode.nodeValue).toBe('Your Cold CEO Roommate [WLW]');

    dispose();

    expect(title.firstChild).toBe(textNode);
    expect(textNode.nodeValue).toBe('YOUR COLD CEO ROOMMATE [WLW]');
  });

  it('skips editable elements and overlay root', () => {
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    const inner = document.createElement('div');
    inner.className = 'pp-cc-name';
    inner.textContent = 'SHOUTING EDITABLE TITLE';
    editable.appendChild(inner);
    document.body.appendChild(editable);

    const dispose = installTitleNormalizer();
    expect(inner.textContent).toBe('SHOUTING EDITABLE TITLE');
    dispose();
  });
});
