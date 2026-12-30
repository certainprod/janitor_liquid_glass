/**
 * Firefox / Zen Browser content-script runtime shims for bilalgursen/liquid-glass.
 *
 * Kept outside `src/components/liquid-glass/` so the vendored library remains untouched:
 * 1. Rebinds `requestIdleCallback` / `cancelIdleCallback` to `window` (with setTimeout fallback)
 *    because Firefox throws "called on an object that does not implement interface Window" on
 *    detached calls from content scripts.
 * 2. Guards `CanvasRenderingContext2D.prototype.drawImage` inside the extension's isolated world
 *    so any drawable that would taint either Canvas2D (`getImageData`) OR WebGL2 (`texImage2D`)
 *    is skipped before it can poison `dom-snapshot.ts` / `engine.ts` snapshot canvases.
 */

type Verdict = { key: string; ok: boolean };

function drawableKey(source: CanvasImageSource): string | null {
  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
    return source.currentSrc || source.src || '';
  }
  if (typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement) {
    return source.currentSrc || source.src || '';
  }
  return null;
}

function isUnreadyMedia(source: CanvasImageSource): boolean {
  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
    return !source.complete || source.naturalWidth === 0;
  }
  if (typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement) {
    return source.readyState < 2 || source.videoWidth === 0;
  }
  if (typeof HTMLCanvasElement !== 'undefined' && source instanceof HTMLCanvasElement) {
    return source.width === 0 || source.height === 0;
  }
  return false;
}

/**
 * Rebinds `requestIdleCallback` / `cancelIdleCallback` on `globalThis` and `window`
 * so detached calls never throw Window-interface TypeErrors in Firefox content scripts.
 */
export function bindIdleCallbacksToWindow(): () => void {
  const g = globalThis as typeof window;
  const origReq = window.requestIdleCallback;
  const origCancel = window.cancelIdleCallback;

  const setProp = <K extends 'requestIdleCallback' | 'cancelIdleCallback'>(
    target: Window,
    key: K,
    value: Window[K],
  ) => {
    try {
      target[key] = value;
    } catch {
      try {
        Object.defineProperty(target, key, {
          value,
          configurable: true,
          writable: true,
        });
      } catch {
        // Property is non-configurable in this environment.
      }
    }
  };

  if (typeof origReq === 'function') {
    const safeReq: typeof window.requestIdleCallback = (cb, opts) => {
      try {
        return origReq.call(window, cb, opts);
      } catch {
        return window.setTimeout(
          () => cb({ didTimeout: false, timeRemaining: () => 50 }),
          opts?.timeout ?? 16,
        );
      }
    };
    setProp(g, 'requestIdleCallback', safeReq);
    if (g !== window) setProp(window, 'requestIdleCallback', safeReq);
  }

  if (typeof origCancel === 'function') {
    const safeCancel: typeof window.cancelIdleCallback = (id) => {
      try {
        origCancel.call(window, id);
      } catch {
        window.clearTimeout(id);
      }
    };
    setProp(g, 'cancelIdleCallback', safeCancel);
    if (g !== window) setProp(window, 'cancelIdleCallback', safeCancel);
  }

  return () => {
    if (typeof origReq === 'function') {
      setProp(g, 'requestIdleCallback', origReq);
      if (g !== window) setProp(window, 'requestIdleCallback', origReq);
    }
    if (typeof origCancel === 'function') {
      setProp(g, 'cancelIdleCallback', origCancel);
      if (g !== window) setProp(window, 'cancelIdleCallback', origCancel);
    }
  };
}

/**
 * Installs a Canvas2D `drawImage` guard in the content script's isolated world.
 * Prevents cross-origin / SVG / foreign-canvas drawables from tainting `liquid-glass`'s
 * reusable snapshot canvases (`layers.back`, `around`, `page`, `scratch`), eliminating
 * per-frame `SecurityError` throws in `gl.texSubImage2D` and `glanceCtx.getImageData`.
 */
export function installFirefoxWebGLGuard(): () => void {
  if (typeof CanvasRenderingContext2D === 'undefined') {
    return () => {};
  }

  const proto = CanvasRenderingContext2D.prototype;
  const origDrawImage = proto.drawImage;
  if (typeof origDrawImage !== 'function') {
    return () => {};
  }

  const isChromium =
    typeof navigator !== 'undefined' && /Chrome|Chromium|Edg\//i.test(navigator.userAgent);

  // On Chromium, `dom-snapshot.ts` already verifies every external image, SVG,
  // canvas, and video with `isClean()` before drawing, and Chromium does not suffer
  // from Firefox's Expanded Principal 2D-clean/WebGL2-tainted mismatch. Skipping the
  // `drawImage` prototype patch avoids redundant GPU->CPU `getImageData` stalls on
  // connected canvases (such as TahoeSilkCanvas) and every snapshot draw.
  if (isChromium) {
    return () => {};
  }

  const verdicts = new WeakMap<object, Verdict>();
  // Detached offscreen canvases (e.g. liquid-glass scratch/page/around canvases)
  // that have passed verification stay clean because this guard blocks tainting draws.
  const verifiedDetachedCanvases = new WeakSet<HTMLCanvasElement>();

  let probeCanvas2d: HTMLCanvasElement | null = null;
  let probeCtx2d: CanvasRenderingContext2D | null = null;
  let glProbeCanvas: HTMLCanvasElement | null = null;
  let glProbe: WebGL2RenderingContext | null = null;
  let glProbeTex: WebGLTexture | null = null;
  let glChecked = false;
  let probing = false;

  const ensureProbe2d = (): CanvasRenderingContext2D | null => {
    if (probeCtx2d) return probeCtx2d;
    probeCanvas2d = document.createElement('canvas');
    probeCanvas2d.width = 1;
    probeCanvas2d.height = 1;
    probeCtx2d = probeCanvas2d.getContext('2d', { willReadFrequently: true });
    return probeCtx2d;
  };

  const ensureGlProbe = (): WebGL2RenderingContext | null => {
    if (glProbe && typeof glProbe.isContextLost === 'function' && glProbe.isContextLost()) {
      glProbe = null;
      glProbeTex = null;
      glProbeCanvas = null;
      glChecked = false;
    }
    if (glChecked) return glProbe;
    glChecked = true;
    try {
      glProbeCanvas = document.createElement('canvas');
      glProbeCanvas.width = 1;
      glProbeCanvas.height = 1;
      const ctx = glProbeCanvas.getContext('webgl2', {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
      });
      if (ctx) {
        glProbeTex = ctx.createTexture();
        ctx.bindTexture(ctx.TEXTURE_2D, glProbeTex);
        glProbe = ctx;
      }
    } catch {
      glProbe = null;
    }
    return glProbe;
  };

  const probeDrawable = (source: CanvasImageSource): boolean => {
    probing = true;
    try {
      const pctx = ensureProbe2d();
      if (!pctx || !probeCanvas2d) return false;
      if (typeof pctx.clearRect === 'function') {
        pctx.clearRect(0, 0, 1, 1);
      }

      (
        origDrawImage as (
          this: CanvasRenderingContext2D,
          image: CanvasImageSource,
          dx: number,
          dy: number,
          dw: number,
          dh: number,
        ) => void
      ).call(pctx, source, 0, 0, 1, 1);
      // 1. Verify Canvas2D readback (getImageData).
      pctx.getImageData(0, 0, 1, 1);

      // 2. Verify WebGL2 texture upload on non-Chromium (catches Firefox/Zen quirks where 2D
      //    passes under an Expanded Principal or SVG draw, while texImage2D throws SecurityError).
      const gl = ensureGlProbe();
      if (gl && glProbeTex && (typeof gl.isContextLost !== 'function' || !gl.isContextLost())) {
        gl.bindTexture(gl.TEXTURE_2D, glProbeTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, probeCanvas2d);
      }

      return true;
    } catch {
      // Discard probe canvas after a taint error so subsequent clean images are not poisoned.
      probeCanvas2d = null;
      probeCtx2d = null;
      return false;
    } finally {
      probing = false;
    }
  };

  const isSafeSource = (source: CanvasImageSource, targetCanvas: HTMLCanvasElement): boolean => {
    if (source === targetCanvas) return true;
    if (isUnreadyMedia(source)) return false;

    if (typeof HTMLCanvasElement !== 'undefined' && source instanceof HTMLCanvasElement) {
      if (source.hasAttribute('data-lg-trusted-canvas')) {
        return true;
      }
      if (!source.isConnected && verifiedDetachedCanvases.has(source)) {
        return true;
      }
      const ok = probeDrawable(source);
      if (ok && !source.isConnected) {
        verifiedDetachedCanvases.add(source);
      }
      return ok;
    }

    const key = drawableKey(source);
    if (key !== null && typeof source === 'object' && source !== null) {
      const cached = verdicts.get(source);
      if (cached && cached.key === key) {
        return cached.ok;
      }
      const ok = probeDrawable(source);
      verdicts.set(source, { key, ok });
      return ok;
    }

    return probeDrawable(source);
  };

  const guardedDrawImage = function (
    this: CanvasRenderingContext2D,
    source: CanvasImageSource,
    ...rest: unknown[]
  ) {
    // Allow internal probes and dom-snapshot.ts's own 1x1 `isClean()` probe to run untouched.
    if (probing || !this.canvas || (this.canvas.width <= 1 && this.canvas.height <= 1)) {
      return (origDrawImage as (...args: unknown[]) => void).call(this, source, ...rest);
    }

    if (!isSafeSource(source, this.canvas)) {
      return;
    }

    return (origDrawImage as (...args: unknown[]) => void).call(this, source, ...rest);
  };

  proto.drawImage = guardedDrawImage as typeof proto.drawImage;

  return () => {
    if (proto.drawImage === (guardedDrawImage as typeof proto.drawImage)) {
      proto.drawImage = origDrawImage;
    }
    if (glProbe) {
      if (glProbeTex) glProbe.deleteTexture(glProbeTex);
      glProbe.getExtension('WEBGL_lose_context')?.loseContext();
      glProbe = null;
      glProbeTex = null;
      glProbeCanvas = null;
    }
    probeCtx2d = null;
    probeCanvas2d = null;
  };
}
