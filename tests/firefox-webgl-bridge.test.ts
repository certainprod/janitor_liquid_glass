// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  bindIdleCallbacksToWindow,
  installFirefoxWebGLGuard,
} from '@/adapters/firefox-webgl-bridge';

describe('bindIdleCallbacksToWindow', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('falls back to setTimeout when detached requestIdleCallback throws Window TypeError', () => {
    vi.useFakeTimers();
    const throwingReq = vi.fn(() => {
      throw new TypeError("'requestIdleCallback' called on an object that does not implement interface Window.");
    });
    const throwingCancel = vi.fn(() => {
      throw new TypeError("'cancelIdleCallback' called on an object that does not implement interface Window.");
    });

    (window as unknown as Record<string, unknown>).requestIdleCallback = throwingReq;
    (window as unknown as Record<string, unknown>).cancelIdleCallback = throwingCancel;

    const restore = bindIdleCallbacksToWindow();
    const cb = vi.fn();

    const id = requestIdleCallback(cb, { timeout: 25 });
    expect(cb).not.toHaveBeenCalled();
    vi.advanceTimersByTime(25);
    expect(cb).toHaveBeenCalledTimes(1);

    // cancelIdleCallback fallback should not throw
    expect(() => cancelIdleCallback(id)).not.toThrow();

    restore();
    expect(window.requestIdleCallback).toBe(throwingReq);
    expect(window.cancelIdleCallback).toBe(throwingCancel);
    vi.useRealTimers();
  });
});

describe('installFirefoxWebGLGuard', () => {
  const origCanvas2D = (globalThis as Record<string, unknown>).CanvasRenderingContext2D;
  const origGetContext = HTMLCanvasElement.prototype.getContext;

  afterEach(() => {
    (globalThis as Record<string, unknown>).CanvasRenderingContext2D = origCanvas2D;
    HTMLCanvasElement.prototype.getContext = origGetContext;
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  function setupCanvasMock(options: {
    tainted2D?: Set<unknown>;
    taintedWebGL?: Set<unknown>;
  }) {
    const tainted2D = options.tainted2D ?? new Set<unknown>();
    const taintedWebGL = options.taintedWebGL ?? new Set<unknown>();
    const drawnSources: unknown[] = [];
    const canvasTaint2D = new WeakSet<HTMLCanvasElement>();
    const canvasTaintGL = new WeakSet<HTMLCanvasElement>();
    const loseContext = vi.fn();

    class FakeCanvasRenderingContext2D {
      canvas: HTMLCanvasElement;
      constructor(canvas: HTMLCanvasElement) {
        this.canvas = canvas;
      }
      drawImage(source: unknown) {
        if (this.canvas.width > 1 || this.canvas.height > 1) {
          drawnSources.push(source);
        }
        if (tainted2D.has(source)) canvasTaint2D.add(this.canvas);
        if (taintedWebGL.has(source)) canvasTaintGL.add(this.canvas);
      }
      getImageData() {
        if (canvasTaint2D.has(this.canvas)) {
          throw new DOMException('The operation is insecure.', 'SecurityError');
        }
        return { data: new Uint8ClampedArray(4) };
      }
    }

    const fakeWebGL = {
      TEXTURE_2D: 0x0de1,
      RGBA: 0x1908,
      UNSIGNED_BYTE: 0x1401,
      createTexture: vi.fn(() => ({})),
      bindTexture: vi.fn(),
      deleteTexture: vi.fn(),
      texImage2D: vi.fn((...args: unknown[]) => {
        const source = args[args.length - 1] as HTMLCanvasElement;
        if (canvasTaintGL.has(source)) {
          throw new DOMException('The operation is insecure.', 'SecurityError');
        }
      }),
      getExtension: vi.fn(() => ({ loseContext })),
    };

    (globalThis as Record<string, unknown>).CanvasRenderingContext2D = FakeCanvasRenderingContext2D;

    const ctxMap = new WeakMap<HTMLCanvasElement, FakeCanvasRenderingContext2D>();
    HTMLCanvasElement.prototype.getContext = vi.fn(function (
      this: HTMLCanvasElement,
      kind: string,
    ) {
      if (kind === 'webgl2') return fakeWebGL as unknown as WebGL2RenderingContext;
      if (kind === '2d') {
        let ctx = ctxMap.get(this);
        if (!ctx) {
          ctx = new FakeCanvasRenderingContext2D(this);
          ctxMap.set(this, ctx);
        }
        return ctx as unknown as CanvasRenderingContext2D;
      }
      return null;
    }) as typeof HTMLCanvasElement.prototype.getContext;

    return {
      FakeCanvasRenderingContext2D,
      drawnSources,
      fakeWebGL,
      loseContext,
    };
  }

  function makeImage(src: string, loaded = true): HTMLImageElement {
    const img = document.createElement('img');
    Object.defineProperty(img, 'src', { value: src, configurable: true });
    Object.defineProperty(img, 'currentSrc', { value: src, configurable: true });
    Object.defineProperty(img, 'complete', { value: loaded, configurable: true });
    Object.defineProperty(img, 'naturalWidth', { value: loaded ? 64 : 0, configurable: true });
    return img;
  }

  it('blocks images that taint Canvas2D OR WebGL2 while allowing clean images', () => {
    const cleanImg = makeImage('https://janitorai.com/clean.png');
    const tainted2DImg = makeImage('https://ella.janitorai.com/avatar.png');
    const taintedWebGLOnlyImg = makeImage('data:image/svg+xml;charset=utf-8,<svg/>');

    const { drawnSources, FakeCanvasRenderingContext2D, loseContext } = setupCanvasMock({
      tainted2D: new Set([tainted2DImg]),
      taintedWebGL: new Set([taintedWebGLOnlyImg]),
    });

    const origDrawImage = FakeCanvasRenderingContext2D.prototype.drawImage;
    const restore = installFirefoxWebGLGuard();

    const target = document.createElement('canvas');
    target.width = 400;
    target.height = 300;
    const ctx = target.getContext('2d')!;

    ctx.drawImage(cleanImg, 0, 0);
    ctx.drawImage(tainted2DImg, 0, 0);
    ctx.drawImage(taintedWebGLOnlyImg, 0, 0);

    expect(drawnSources).toEqual([cleanImg]);

    restore();
    expect(FakeCanvasRenderingContext2D.prototype.drawImage).toBe(origDrawImage);
    expect(loseContext).toHaveBeenCalledTimes(1);
  });

  it('leaves 1x1 probe canvases untouched so dom-snapshot isClean() still receives SecurityError', () => {
    const taintedImg = makeImage('https://ella.janitorai.com/logo.png');
    setupCanvasMock({ tainted2D: new Set([taintedImg]) });

    const restore = installFirefoxWebGLGuard();

    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const pctx = probe.getContext('2d')!;

    pctx.drawImage(taintedImg, 0, 0, 1, 1);
    expect(() => pctx.getImageData(0, 0, 1, 1)).toThrow(/insecure/i);

    restore();
  });

  it('re-probes connected page canvases so a canvas tainted after initial render is blocked', () => {
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = 100;
    pageCanvas.height = 100;
    document.body.appendChild(pageCanvas);

    const tainted2D = new Set<unknown>();
    const { drawnSources } = setupCanvasMock({ tainted2D });

    const restore = installFirefoxWebGLGuard();

    const target = document.createElement('canvas');
    target.width = 400;
    target.height = 300;
    const ctx = target.getContext('2d')!;

    // Frame 1: clean
    ctx.drawImage(pageCanvas, 0, 0);
    expect(drawnSources).toHaveLength(1);

    // Frame 2: pageCanvas gets tainted
    tainted2D.add(pageCanvas);
    ctx.drawImage(pageCanvas, 0, 0);
    expect(drawnSources).toHaveLength(1);

    restore();
  });

  it('bypasses probing for connected trusted canvases marked data-lg-trusted-canvas', () => {
    const trustedCanvas = document.createElement('canvas');
    trustedCanvas.width = 320;
    trustedCanvas.height = 180;
    trustedCanvas.setAttribute('data-lg-trusted-canvas', '');
    document.body.appendChild(trustedCanvas);

    const untrustedCanvas = document.createElement('canvas');
    untrustedCanvas.width = 120;
    untrustedCanvas.height = 120;
    document.body.appendChild(untrustedCanvas);

    const { drawnSources, fakeWebGL } = setupCanvasMock({});
    const restore = installFirefoxWebGLGuard();

    const target = document.createElement('canvas');
    target.width = 400;
    target.height = 300;
    const ctx = target.getContext('2d')!;

    ctx.drawImage(trustedCanvas, 0, 0);
    ctx.drawImage(trustedCanvas, 0, 0);
    expect(drawnSources).toHaveLength(2);
    expect(fakeWebGL.texImage2D).not.toHaveBeenCalled();

    ctx.drawImage(untrustedCanvas, 0, 0);
    expect(drawnSources).toHaveLength(3);
    expect(fakeWebGL.texImage2D).toHaveBeenCalledTimes(1);

    restore();
  });

  it('skips drawImage monkey-patching on Chromium to avoid redundant GPU readback stalls', () => {
    const origUA = navigator.userAgent;
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      configurable: true,
    });
    const { FakeCanvasRenderingContext2D } = setupCanvasMock({});
    const origDrawImage = FakeCanvasRenderingContext2D.prototype.drawImage;

    const restore = installFirefoxWebGLGuard();
    expect(FakeCanvasRenderingContext2D.prototype.drawImage).toBe(origDrawImage);

    restore();
    Object.defineProperty(navigator, 'userAgent', { value: origUA, configurable: true });
  });
});
