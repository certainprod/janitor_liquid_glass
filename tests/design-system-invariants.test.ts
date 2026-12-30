import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');

const STYLE_FILES = [
  'src/styles/overlay.css',
  'src/styles/design-primitives.css',
  'src/styles/chat-skin.css',
  'src/styles/character-skin.css',
  'src/styles/site-skin.css',
  'src/styles/site/shared.css',
  'src/styles/site/workspace.css',
  'src/styles/site/catalog.css',
  'src/styles/site/profile.css',
  'src/styles/site/scripts.css',
  'src/styles/mobile-skin.css',
] as const;

const ROUTE_SKIN_FILES = [
  'src/styles/chat-skin.css',
  'src/styles/character-skin.css',
  'src/styles/site/shared.css',
  'src/styles/site/workspace.css',
  'src/styles/site/catalog.css',
  'src/styles/site/profile.css',
  'src/styles/site/scripts.css',
] as const;

interface CssRule {
  file: string;
  selector: string;
  body: string;
  atRules: string[];
}

function readProjectFile(relPath: string): string {
  return readFileSync(resolve(ROOT, relPath), 'utf8');
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/**
 * Lightweight balanced-brace CSS rule extractor.
 * Unwraps nested @media / @supports / @starting-style / @layer blocks
 * and skips @keyframes so rule-level invariant checks inspect actual declarations.
 */
function parseCssRules(file: string, rawCss: string): CssRule[] {
  const css = stripCssComments(rawCss);
  const rules: CssRule[] = [];

  function walk(input: string, atRules: string[]) {
    let i = 0;
    const len = input.length;

    while (i < len) {
      while (i < len && /\s/.test(input[i])) i++;
      if (i >= len) break;

      const start = i;
      let braceIdx = -1;
      let semiIdx = -1;
      while (i < len) {
        const ch = input[i];
        if (ch === '{') {
          braceIdx = i;
          break;
        }
        if (ch === ';') {
          semiIdx = i;
          break;
        }
        i++;
      }

      if (semiIdx !== -1 && (braceIdx === -1 || semiIdx < braceIdx)) {
        i = semiIdx + 1;
        continue;
      }
      if (braceIdx === -1) break;

      const header = input.slice(start, braceIdx).trim();

      let depth = 1;
      let j = braceIdx + 1;
      while (j < len && depth > 0) {
        if (input[j] === '{') depth++;
        else if (input[j] === '}') depth--;
        j++;
      }
      const blockBody = input.slice(braceIdx + 1, j - 1);
      i = j;

      if (header.startsWith('@')) {
        if (/^@(-webkit-)?keyframes\b/i.test(header)) continue;
        walk(blockBody, [...atRules, header]);
      } else if (header.length > 0) {
        rules.push({ file, selector: header, body: blockBody, atRules });
      }
    }
  }

  walk(css, []);
  return rules;
}

/** Split a selector list on top-level commas (ignoring commas inside :is(...), :not(...), etc.). */
function splitSelectors(selectorList: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < selectorList.length; i++) {
    const ch = selectorList[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      out.push(selectorList.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = selectorList.slice(start).trim();
  if (tail) out.push(tail);
  return out;
}

/** Extract the rightmost compound selector (subject) after the last top-level combinator. */
function getSelectorSubject(selector: string): string {
  let depth = 0;
  let lastSplit = -1;
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    else if (depth === 0 && (/\s/.test(ch) || ch === '>' || ch === '+' || ch === '~')) {
      lastSplit = i;
    }
  }
  return selector.slice(lastSplit + 1).trim();
}

function parseDeclarations(body: string): Array<{ prop: string; value: string }> {
  const decls: Array<{ prop: string; value: string }> = [];
  for (const part of body.split(';')) {
    const idx = part.indexOf(':');
    if (idx === -1) continue;
    const prop = part.slice(0, idx).trim().toLowerCase();
    const value = part.slice(idx + 1).trim();
    if (prop && value) decls.push({ prop, value });
  }
  return decls;
}

const ALL_RULES = STYLE_FILES.flatMap((file) => parseCssRules(file, readProjectFile(file)));

describe('Design System Invariants (docs/design-system.md)', () => {
  describe('1. Unified --lg-* tokens & cascade order', () => {
    it('loads overlay.css statically and enforces design-primitives -> route skins -> mobile cascade order in route-styles.ts', () => {
      const mountShell = readProjectFile('src/shell/mount-shell.tsx');
      expect(mountShell).toContain("'@/styles/overlay.css'");
      expect(mountShell).toContain("'@/shell/route-styles'");

      const routeStyles = readProjectFile('src/shell/route-styles.ts');
      const idxPrimitives = routeStyles.indexOf("'design-primitives'");
      const idxChat = routeStyles.indexOf("'chat'");
      const idxChar = routeStyles.indexOf("'character'");
      const idxShared = routeStyles.indexOf("'site-shared'");
      const idxWorkspace = routeStyles.indexOf("'site-workspace'");
      const idxCatalog = routeStyles.indexOf("'site-catalog'");
      const idxProfile = routeStyles.indexOf("'site-profile'");
      const idxScripts = routeStyles.indexOf("'site-scripts'");
      const idxMobile = routeStyles.indexOf("'mobile'");

      expect(idxPrimitives).toBeGreaterThan(-1);
      expect(idxChat).toBeGreaterThan(idxPrimitives);
      expect(idxChar).toBeGreaterThan(idxPrimitives);
      expect(idxShared).toBeGreaterThan(idxPrimitives);
      expect(idxWorkspace).toBeGreaterThan(idxShared);
      expect(idxCatalog).toBeGreaterThan(idxWorkspace);
      expect(idxProfile).toBeGreaterThan(idxCatalog);
      expect(idxScripts).toBeGreaterThan(idxProfile);
      expect(idxMobile).toBeGreaterThan(idxScripts);
    });

    it('eliminates deprecated per-skin legacy --lg-* variables across all stylesheets', () => {
      const legacyRe =
        /--lg-(char-|site-|apple-|chrome-surface|card-surface|jai-(surface|border|highlight|shadow|blur))\b/g;

      const violations: string[] = [];
      for (const file of STYLE_FILES) {
        const css = stripCssComments(readProjectFile(file));
        const matches = css.match(legacyRe);
        if (matches) {
          violations.push(`${file}: ${[...new Set(matches)].join(', ')}`);
        }
      }

      expect(violations).toEqual([]);
    });

    it('ensures every var(--lg-*) used in stylesheets is defined in design-primitives.css or is a known runtime var', () => {
      const primitives = stripCssComments(readProjectFile('src/styles/design-primitives.css'));
      const definedTokens = new Set(
        [...primitives.matchAll(/(--lg-[a-z0-9-]+)\s*:/g)].map((m) => m[1]),
      );

      const runtimeTokens = new Set([
        '--lg-jai-art-url',
        '--lg-jai-art-blur',
        '--lg-jai-art-brightness',
        '--lg-mx',
        '--lg-my',
        '--lg-slider-pct',
        '--lg-dock-top',
        '--lg-dock-left',
        '--lg-card-desc-lines',
        '--lg-aura-angle',
        '--lg-title-scroll',
        '--lg-title-scroll-dur',
        '--lg-cta-scroll',
        '--lg-cta-scroll-dur',
      ]);

      const unknown: string[] = [];
      for (const file of STYLE_FILES) {
        const css = stripCssComments(readProjectFile(file));
        for (const m of css.matchAll(/var\(\s*(--lg-[a-z0-9-]+)/g)) {
          const token = m[1];
          if (!definedTokens.has(token) && !runtimeTokens.has(token)) {
            unknown.push(`${file}: ${token}`);
          }
        }
      }

      expect([...new Set(unknown)]).toEqual([]);
    });

    it('keeps site-skin.css as a thin barrel importing src/styles/site/*.css in cascade order', () => {
      const barrel = readProjectFile('src/styles/site-skin.css');
      const lines = barrel.trim().split(/\r?\n/);
      expect(lines.length).toBeLessThanOrEqual(20);

      const expectedImports = [
        '@import "./site/shared.css";',
        '@import "./site/workspace.css";',
        '@import "./site/catalog.css";',
        '@import "./site/profile.css";',
        '@import "./site/scripts.css";',
      ];
      let prevIdx = -1;
      for (const imp of expectedImports) {
        const idx = barrel.indexOf(imp);
        expect(idx, `missing ${imp} in site-skin.css`).toBeGreaterThan(prevIdx);
        prevIdx = idx;
      }
    });

    it('defines --lg-surface-floating-dark tokens for readable controls on light backgrounds', () => {
      const primitives = readProjectFile('src/styles/design-primitives.css');
      expect(primitives).toContain('--lg-surface-floating-dark:');
      expect(primitives).toContain('--lg-surface-floating-dark-hover:');
    });

    it('keeps detached single-route stylesheets free of unscoped cross-route rules', () => {
      const singleRouteFiles: Array<[string, string]> = [
        ['src/styles/chat-skin.css', '[data-lg-route="chat"]'],
        ['src/styles/character-skin.css', '[data-lg-route="character"]'],
        ['src/styles/site/scripts.css', '[data-lg-route="scripts"]'],
      ];

      const violations: string[] = [];
      for (const [file, requiredRoute] of singleRouteFiles) {
        const rules = parseCssRules(file, readProjectFile(file));
        for (const rule of rules) {
          for (const sel of splitSelectors(rule.selector)) {
            if (!sel.includes(requiredRoute)) {
              violations.push(`${file} :: ${sel}`);
            }
          }
        }
      }

      expect(violations).toEqual([]);
    });
  });

  describe('2. No artificial linear background gradients', () => {
    it('forbids linear-gradient() in background/background-image except grid hairline and range slider track', () => {
      const violations: string[] = [];

      for (const rule of ALL_RULES) {
        for (const { prop, value } of parseDeclarations(rule.body)) {
          if (prop !== 'background' && prop !== 'background-image') continue;
          if (!/linear-gradient\s*\(/i.test(value)) continue;

          // Explicitly allowed non-surface patterns:
          const isGridHairline =
            rule.file === 'src/styles/chat-skin.css' &&
            rule.selector.includes('[data-lg-backdrop="grid"]');
          const isSliderTrack =
            rule.file === 'src/styles/overlay.css' && rule.selector.includes('.lg-ui-slider');

          if (!isGridHairline && !isSliderTrack) {
            violations.push(`${rule.file} :: ${rule.selector} -> ${prop}: ${value.slice(0, 80)}`);
          }
        }
      }

      expect(violations).toEqual([]);
    });
  });

  describe('3. No nested backdrop-filter layers (nestedBlurs guard)', () => {
    it('defines the anti-flicker nested backdrop-filter reset in design-primitives.css', () => {
      const primitives = readProjectFile('src/styles/design-primitives.css');
      expect(primitives).toContain('[class*="_accordionPanel_"]');
      expect(primitives).toContain('[class*="_bar_1vqwy_"]');
      expect(primitives).toContain('[class*="_section_zu1b3_"]');
      expect(primitives).toContain('[class*="_pageSidebar_smz2k_"]');
      expect(primitives).toContain('[class*="_listPanel_1cz0c_"]');
      expect(primitives).toContain('backdrop-filter: none');
    });

    it('never enables backdrop-filter: blur(...) on inner surfaces inside blurred parents', () => {
      const forbiddenInnerBlurTargets = [
        /_accordionPanel_/,
        /_bar_1vqwy_/,
        /\.pp-top-bar\b(?!-)/,
        /\.pp-uc-options-menu-list\b/,
      ];

      const violations: string[] = [];
      for (const rule of ALL_RULES) {
        const hasBlur = parseDeclarations(rule.body).some(
          ({ prop, value }) =>
            (prop === 'backdrop-filter' || prop === '-webkit-backdrop-filter') &&
            /\bblur\s*\(/i.test(value),
        );
        if (!hasBlur) continue;

        for (const sel of splitSelectors(rule.selector)) {
          const subject = getSelectorSubject(sel);
          if (forbiddenInnerBlurTargets.some((re) => re.test(subject))) {
            violations.push(`${rule.file} :: ${sel}`);
          }
          // Composer buttons or controls inside a blurred composer/dialog/header must not blur
          if (
            (/\[data-chat-composer="true"\]\s+\S/.test(sel) ||
              /\.chakra-modal__content\s+\S/.test(sel) ||
              /header(?:\[[^\]]+\]|\.[a-z0-9_-]+)*\s+\S/i.test(sel) ||
              /\[class\*="_panel_rum1c_"\]\s+\.custom-select__menu/.test(sel)) &&
            !/\[role="tooltip"\]/.test(subject)
          ) {
            violations.push(`${rule.file} :: nested blur -> ${sel}`);
          }
        }
      }

      expect(violations).toEqual([]);
    });

    it('excludes SiteSwitchesBridge attributes and fixes chat-button sibling spacing', () => {
      const overlay = readProjectFile('src/styles/overlay.css');
      const primitives = readProjectFile('src/styles/design-primitives.css');
      expect(overlay).toContain('[data-lg-site-switch-slot]');
      expect(overlay).toContain(
        '[data-lg-portal-slot="chat-button"] + [data-lg-replaced="true"] + [data-lg-portal-slot="chat-button"]',
      );
      expect(primitives).toContain('[data-lg-site-switch-slot]');
      expect(primitives).toContain('[data-lg-site-switch-replaced]');
    });

    it('keeps Tier-3 content cards and static workspace sections free of backdrop-filter: blur(...)', () => {
      const tier3Targets = [
        /\.pp-cc-wrapper\b/,
        /_chatCard_1qat4_/,
        /_card_lixs0_/,
        /_card_18kvw_/,
        /_entryCard_b9f6y_/,
        /_card_1p3xh_/,
        /_section_zu1b3_/,
        /_panel_1xgbr_/,
        /_panel_15zpn_/,
      ];

      const violations: string[] = [];
      for (const rule of ALL_RULES) {
        const hasBlur = parseDeclarations(rule.body).some(
          ({ prop, value }) =>
            (prop === 'backdrop-filter' || prop === '-webkit-backdrop-filter') &&
            /\bblur\s*\(/i.test(value),
        );
        if (!hasBlur) continue;

        for (const sel of splitSelectors(rule.selector)) {
          const subject = getSelectorSubject(sel);
          if (tier3Targets.some((re) => re.test(subject))) {
            violations.push(`${rule.file} :: Tier-3 blur -> ${sel}`);
          }
        }
      }

      expect(violations).toEqual([]);
    });
  });

  describe('4. Chat virtualizer protection (_messageDisplayWrapper_ & _scroller_)', () => {
    it('never overrides padding, margin, overflow, or clip-path directly on virtualizer rows or scroller', () => {
      const forbiddenProps = /^(padding|margin|overflow|clip-path)(-|$)/;
      const violations: string[] = [];

      for (const rule of ALL_RULES) {
        const decls = parseDeclarations(rule.body);
        const badDecls = decls.filter(({ prop }) => forbiddenProps.test(prop));
        if (badDecls.length === 0) continue;

        for (const sel of splitSelectors(rule.selector)) {
          const subject = getSelectorSubject(sel);
          // Ignore pseudo-elements (`::before`/`::after`) — they do not alter virtualizer row geometry
          if (/::(before|after)\b/.test(subject)) continue;

          // Only flag when the rule directly targets _messageDisplayWrapper_ or _scroller_ itself
          // (not a descendant like `_scroller_ > div:last-child` or `_messageDisplayWrapper_ [class*="_messageContent_"]`)
          const targetsVirtualizer =
            (subject.includes('_messageDisplayWrapper_') || subject.includes('_scroller_')) &&
            !subject.includes(':not([class*="_messageDisplayWrapper_"]');

          if (!targetsVirtualizer) continue;

          const filteredBad = badDecls.filter(({ prop, value }) => {
            // Horizontal centering (`margin-inline: auto`) for compact/wide presets does not affect vertical row heights
            if (
              subject.includes('_messageDisplayWrapper_') &&
              prop === 'margin-inline' &&
              /^auto\b/.test(value)
            ) {
              return false;
            }
            // Public-chat bottom clearance above floating `_peekWrapper_` card
            if (
              subject.includes('_scroller_') &&
              sel.includes('[data-lg-peek-open="true"]') &&
              prop === 'padding-bottom'
            ) {
              return false;
            }
            return true;
          });

          if (filteredBad.length > 0) {
            violations.push(
              `${rule.file} :: ${sel} -> ${filteredBad.map((d) => `${d.prop}: ${d.value}`).join('; ')}`,
            );
          }
        }
      }

      expect(violations).toEqual([]);
    });
  });

  describe('5. Cloudflare Turnstile & CAPTCHA protection', () => {
    it('explicitly excludes Turnstile from generic input and dialog rules in design-primitives.css', () => {
      const primitives = readProjectFile('src/styles/design-primitives.css');
      expect(primitives).toContain(':not(.cf-turnstile *)');
      expect(primitives).toContain(':not([class*="turnstile" i] *)');
      expect(primitives).toContain(':not(.cf-turnstile)');
      expect(primitives).toContain(':not([class*="turnstile" i])');
    });

    it('never styles, filters, blurs, clips, or hides Cloudflare Turnstile or challenge elements', () => {
      const cfRe = /cf-turnstile|turnstile|cf-wrapper|challenge-running|challenges\.cloudflare\.com/i;
      const violations: string[] = [];

      for (const rule of ALL_RULES) {
        for (const sel of splitSelectors(rule.selector)) {
          // Strip `:not(...)` clauses so exclusion guards are not treated as targeting Turnstile
          const withoutNot = sel.replace(/:not\([^)]*\)/g, '');
          if (cfRe.test(withoutNot)) {
            violations.push(`${rule.file} :: ${sel}`);
          }
        }
      }

      expect(violations).toEqual([]);
    });
  });

  describe('6. prefers-reduced-motion: reduce contract', () => {
    it('collapses transitions and animations in design-primitives.css under prefers-reduced-motion: reduce', () => {
      const primitives = readProjectFile('src/styles/design-primitives.css');
      expect(primitives).toMatch(/@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/);
      expect(primitives).toContain('transition-duration: 0.01ms');
      expect(primitives).toContain('animation-duration: 0.01ms');
    });

    it('checks prefers-reduced-motion in all motion adapters and animated canvas', () => {
      const motionFiles = [
        'src/adapters/segmented-slider.ts',
        'src/adapters/details-animator.ts',
        'src/adapters/exit-animator.ts',
        'src/adapters/chat-streaming.ts',
        'src/shell/TahoeSilkCanvas.tsx',
      ];

      for (const file of motionFiles) {
        const src = readProjectFile(file);
        expect(src, `${file} must respect prefers-reduced-motion: reduce`).toMatch(
          /prefers-reduced-motion:\s*reduce/,
        );
      }
    });
  });

  describe('7. Event card palette preservation (_wrapperDefault_ guard)', () => {
    it('never strips event gradients or stars (only softens them via opacity/filter)', () => {
      const violations: string[] = [];

      for (const file of ROUTE_SKIN_FILES) {
        const rules = parseCssRules(file, readProjectFile(file));
        for (const rule of rules) {
          const stripsVisual =
            /\bdisplay\s*:\s*none\b/i.test(rule.body) ||
            /\bopacity\s*:\s*0(?:\.0+)?(?:\s*!important)?\s*(?:;|$)/i.test(rule.body) ||
            /\bbackground(?:-image)?\s*:\s*none\b/i.test(rule.body);
          if (!stripsVisual) continue;

          for (const sel of splitSelectors(rule.selector)) {
            if (
              /\.pp-cc-gradient-[123]|\.pp-cc-star\b(?!-line)/.test(sel) &&
              (sel.includes(':not([class*="_wrapperDefault_"])') ||
                (!sel.includes('_wrapperDefault_') && !sel.includes('_wrapperUnlinked_')))
            ) {
              violations.push(`${file} :: ${sel}`);
            }
          }
        }
      }

      expect(violations).toEqual([]);
    });
  });

  describe('8. Themed & hashed selector resilience invariants', () => {
    it('pairs themed [class*="_<part>"][class*="_isbad_"] selectors and excludes _avatarRow from hero card outer shell', () => {
      const charCss = readProjectFile('src/styles/character-skin.css');
      const charBridge = readProjectFile('src/shell/CharacterControlsBridge.tsx');
      const charRules = parseCssRules('src/styles/character-skin.css', charCss);

      const badParts = ['description', 'card', 'title', 'actions', 'stack'] as const;
      const violations: string[] = [];

      for (const rule of charRules) {
        for (const sel of splitSelectors(rule.selector)) {
          for (const part of badParts) {
            if (sel.includes(`_${part}_isbad_`) && !sel.includes(`[class*="_${part}"][class*="_isbad_"]`)) {
              violations.push(`character-skin.css missing themed _${part}_isbad_ pair :: ${sel}`);
            }
          }
          const decls = parseDeclarations(rule.body);
          const setsCardBox = decls.some(
            ({ prop, value }) =>
              ((prop === 'background' || prop === 'background-color') && !/transparent|none/i.test(value)) ||
              (prop === 'box-shadow' && !/^none\b/i.test(value)),
          );
          if (
            setsCardBox &&
            sel.includes('.character-card-box') &&
            !getSelectorSubject(sel).includes(':has(') &&
            !sel.includes(':not([class*="_avatarRow"])') &&
            !sel.includes('button.chakra-button') &&
            !sel.includes('a[href*="/profiles/"]')
          ) {
            violations.push(`character-skin.css outer .character-card-box missing :not([class*="_avatarRow"]) :: ${sel}`);
          }
        }
      }

      for (const part of badParts) {
        if (
          charBridge.includes(`_${part}_isbad_`) &&
          !charBridge.includes(`[class*="_${part}"][class*="_isbad_"]`)
        ) {
          violations.push(`CharacterControlsBridge.tsx missing themed _${part}_isbad_ pair`);
        }
      }
      expect(charBridge).toContain('.character-card-box:not([class*="_avatarRow"])');
      expect(violations).toEqual([]);
    });

    it('protects themed _description<Theme>_isbad_ inside creator HTML :not(...) guards and adapters', () => {
      const violations: string[] = [];

      for (const rule of ALL_RULES) {
        for (const sel of splitSelectors(rule.selector)) {
          if (
            sel.includes(':not([class*="_description_"] *)') &&
            !sel.includes(':not([class*="_description"][class*="_isbad_"] *)')
          ) {
            violations.push(`${rule.file} missing :not([class*="_description"][class*="_isbad_"] *) :: ${sel}`);
          }
          if (
            sel.includes(':not([class*="_description_"])') &&
            !sel.includes(':not([class*="_description"][class*="_isbad_"])')
          ) {
            violations.push(`${rule.file} missing :not([class*="_description"][class*="_isbad_"]) :: ${sel}`);
          }
        }
      }

      expect(readProjectFile('src/adapters/details-animator.ts')).toContain(
        '[class*="_description"][class*="_isbad_"]',
      );
      expect(readProjectFile('src/adapters/title-normalizer.ts')).toContain(
        '[class*="_description"][class*="_isbad_"]',
      );
      expect(violations).toEqual([]);
    });

    it('neutralizes gj1jh themed character pattern overlays', () => {
      const charCss = readProjectFile('src/styles/character-skin.css');
      expect(charCss).toContain('[class*="_patternOverlay_gj1jh_"]');
      expect(charCss).toContain('[class*="Pattern"][class*="_gj1jh_"]');
    });

    it('pairs _tags_1lzk6_ and _stack_1lzk6_ with semantic classes and keeps Similar Characters parity', () => {
      const violations: string[] = [];

      for (const rule of ALL_RULES) {
        for (const sel of splitSelectors(rule.selector)) {
          if (sel.includes('_tags_1lzk6_') && !sel.includes('.pp-cc-tags')) {
            violations.push(`${rule.file} missing .pp-cc-tags alongside _tags_1lzk6_ :: ${sel}`);
          }
          if (sel.includes('_stack_1lzk6_') && !sel.includes('.profile-character-card-stack')) {
            violations.push(
              `${rule.file} missing .profile-character-card-stack alongside _stack_1lzk6_ :: ${sel}`,
            );
          }
        }
      }

      const charCss = readProjectFile('src/styles/character-skin.css');
      expect(charCss).toContain('[class*="_section_13utz_"] .pp-cc-wrapper .pp-cc-description[data-lg-desc-media="true"]');
      expect(charCss).toContain('[class*="_section_13utz_"] .pp-cc-wrapper:is([class*="_wrapperDefault_"], [class*="_wrapperUnlinked_"])');
      expect(violations).toEqual([]);
    });
  });
});
