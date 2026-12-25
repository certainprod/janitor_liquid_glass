// ==UserScript==
// @name         JanitorAI iOS Debug Helper
// @namespace    janitorai-liquid-glass
// @version      0.1.0
// @description  Eruda DevTools + live log/DOM bridge from iPhone Safari to PC
// @match        https://janitorai.com/*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @connect      *
// ==/UserScript==

(function () {
  if (window.top !== window.self) return;
  if (window.__lgIosDebugLoaded) return;
  window.__lgIosDebugLoaded = true;

  const SERVER_URL = '__LG_SERVER_URL__';
  const REPORT_URL = `${SERVER_URL}/debug/report`;
  const hasGmXhr = typeof GM_xmlhttpRequest === 'function';
  let isSending = false;

  function sendToPc(type, payload) {
    if (isSending || !hasGmXhr || !SERVER_URL.startsWith('http')) return;
    isSending = true;
    try {
      GM_xmlhttpRequest({
        method: 'POST',
        url: REPORT_URL,
        headers: { 'Content-Type': 'application/json' },
        data: JSON.stringify({
          type,
          url: location.href,
          route: document.documentElement.getAttribute('data-lg-route') || 'unknown',
          ts: new Date().toISOString(),
          payload,
        }),
        timeout: 4000,
        onloadend: () => { isSending = false; },
        onerror: () => { isSending = false; },
        ontimeout: () => { isSending = false; },
      });
    } catch {
      isSending = false;
    }
  }

  function formatArg(arg) {
    if (arg instanceof Error) return `${arg.name}: ${arg.message}`;
    if (typeof arg === 'string') return arg;
    try {
      return JSON.stringify(arg);
    } catch {
      return String(arg);
    }
  }

  // Forward console output to PC server
  ['log', 'warn', 'error'].forEach((level) => {
    const orig = console[level];
    if (typeof orig !== 'function') return;
    console[level] = function (...args) {
      orig.apply(console, args);
      try {
        sendToPc(`console.${level}`, args.map(formatArg).join(' ').slice(0, 1200));
      } catch {
        // Never break host page console calls
      }
    };
  });

  window.addEventListener('error', (event) => {
    sendToPc('window.error', {
      message: event.message,
      source: event.filename,
      line: event.lineno,
      col: event.colno,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    sendToPc('unhandledrejection', formatArg(event.reason));
  });

  // Helper callable from Eruda console: __lgSendSnapshot('.some-selector')
  window.__lgSendSnapshot = function (selector) {
    const el = selector ? document.querySelector(selector) : null;
    if (selector && !el) {
      sendToPc('snapshot', { selector, found: false });
      return { found: false };
    }
    const target = el || document.body;
    const cs = getComputedStyle(target);
    const rect = target.getBoundingClientRect();
    const info = {
      selector: selector || 'body',
      found: true,
      viewport: {
        w: window.innerWidth,
        h: window.innerHeight,
        vvH: window.visualViewport ? Math.round(window.visualViewport.height) : null,
      },
      rect: {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        w: Math.round(rect.width),
        h: Math.round(rect.height),
      },
      styles: {
        display: cs.display,
        position: cs.position,
        overflow: cs.overflow,
        zIndex: cs.zIndex,
        backgroundColor: cs.backgroundColor,
        borderRadius: cs.borderRadius,
        padding: cs.padding,
        margin: cs.margin,
      },
      html: target.outerHTML.slice(0, 2000),
    };
    sendToPc('snapshot', info);
    return info;
  };

  sendToPc('connected', {
    ua: navigator.userAgent,
    viewport: { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio },
    hasGmXhr,
  });

  function collectDiag() {
    const html = document.documentElement;
    const lgAttrs = {};
    for (const name of html.getAttributeNames()) {
      if (name.startsWith('data-lg-')) lgAttrs[name] = html.getAttribute(name);
    }
    const header = document.querySelector('[class*="_headerContainer_"], header');
    const buttons = header
      ? Array.from(header.querySelectorAll('button, a[role="button"], .pp-top-bar-back-button, .profile-top-bar-back-button')).slice(0, 12).map((el) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          const svg = el.querySelector('svg');
          const sr = svg ? svg.getBoundingClientRect() : null;
          const scs = svg ? getComputedStyle(svg) : null;
          return {
            tag: el.tagName,
            cls: String(el.className || '').slice(0, 120),
            text: (el.textContent || '').trim().slice(0, 40),
            rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
            css: {
              display: cs.display,
              padding: cs.padding,
              margin: cs.margin,
              gap: cs.gap,
              justifyContent: cs.justifyContent,
              fontSize: cs.fontSize,
              width: cs.width,
              height: cs.height,
            },
            svg: svg && sr && scs ? {
              viewBox: svg.getAttribute('viewBox'),
              rect: { x: Math.round(sr.x), y: Math.round(sr.y), w: Math.round(sr.width), h: Math.round(sr.height) },
              css: {
                display: scs.display,
                width: scs.width,
                height: scs.height,
                padding: scs.padding,
                margin: scs.margin,
                transform: scs.transform,
                position: scs.position,
              },
              dxFromBtnCenter: Number(((sr.x + sr.width / 2) - (r.x + r.width / 2)).toFixed(1)),
              dyFromBtnCenter: Number(((sr.y + sr.height / 2) - (r.y + r.height / 2)).toFixed(1)),
              html: svg.outerHTML.slice(0, 300),
            } : null,
            children: Array.from(el.childNodes).map((n) => (n.nodeType === 3 ? `#text:${JSON.stringify(n.nodeValue)}` : n.nodeName)).join(','),
          };
        })
      : [];
    const dock = document.querySelector('.lg-floating-dock');
    return {
      url: location.href,
      viewport: {
        w: window.innerWidth,
        h: window.innerHeight,
        vvH: window.visualViewport ? Math.round(window.visualViewport.height) : null,
        dpr: window.devicePixelRatio,
        mq768: window.matchMedia('(max-width: 768px)').matches,
      },
      lgAttrs,
      dockPos: dock ? dock.getAttribute('data-position') : null,
      headerCls: header ? String(header.className || '').slice(0, 120) : null,
      buttons,
    };
  }

  function showDiagOverlay(data) {
    document.getElementById('lg-ios-dbg-panel')?.remove();
    const json = JSON.stringify(data, null, 2);
    const panel = document.createElement('div');
    panel.id = 'lg-ios-dbg-panel';
    panel.style.cssText = 'position:fixed;inset:12px 10px 84px 10px;z-index:2147483647;display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:18px;border:1px solid rgba(255,255,255,.26);background:rgba(12,15,24,.94);color:#eef;font:11px/1.35 ui-monospace,Menlo,monospace;backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);box-shadow:0 16px 40px rgba(0,0,0,.6);';

    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;';
    const title = document.createElement('div');
    title.textContent = 'LG iOS Diagnostics';
    title.style.cssText = 'font:600 13px/1 -apple-system,sans-serif;color:#fff;';

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:6px;';
    const copyBtn = document.createElement('button');
    copyBtn.textContent = 'Copy';
    copyBtn.style.cssText = 'padding:6px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.25);background:#0a84ff;color:#fff;font:600 12px/1 -apple-system,sans-serif;';
    copyBtn.onclick = () => {
      try {
        navigator.clipboard?.writeText(json);
        copyBtn.textContent = 'Copied';
      } catch {
        copyBtn.textContent = 'Fail';
      }
      setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1200);
    };

    const closeBtn = document.createElement('button');
    closeBtn.textContent = 'Close';
    closeBtn.style.cssText = 'padding:6px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.12);color:#fff;font:600 12px/1 -apple-system,sans-serif;';
    closeBtn.onclick = () => panel.remove();

    actions.append(copyBtn, closeBtn);
    bar.append(title, actions);

    const pre = document.createElement('textarea');
    pre.readOnly = true;
    pre.value = json;
    pre.style.cssText = 'flex:1;width:100%;min-height:120px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:rgba(0,0,0,.35);color:#cfe4ff;padding:8px;font:10.5px/1.35 ui-monospace,Menlo,monospace;resize:none;-webkit-user-select:text;user-select:text;';

    panel.append(bar, pre);
    document.body.appendChild(panel);
  }

  // CSP-safe inline diagnostics on tap (no external CDN script blocked by janitorai.com CSP)
  function mountDebugButton() {
    if (document.getElementById('lg-ios-dbg-btn')) return;
    const btn = document.createElement('button');
    btn.id = 'lg-ios-dbg-btn';
    btn.textContent = 'DBG';
    btn.style.cssText = 'position:fixed;right:12px;bottom:146px;z-index:2147483647;padding:7px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.28);background:rgba(15,20,32,.78);color:#fff;font:600 11px/1 -apple-system,sans-serif;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);';
    btn.onclick = () => {
      const data = collectDiag();
      sendToPc('diag', data);
      showDiagOverlay(data);
    };
    document.body.appendChild(btn);
  }

  if (document.body) {
    mountDebugButton();
  } else {
    document.addEventListener('DOMContentLoaded', mountDebugButton, { once: true });
  }
})();
