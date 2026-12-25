import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZES = [16, 32, 48, 96, 128];
const OUT_DIR = path.resolve(process.cwd(), 'public', 'icon');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter none
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Distance to line segment AB in normalized [-1, 1] coords */
function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

/** Signed distance to a macOS Tahoe squircle centered at (0,0) with radius r */
function sdSquircle(x, y, r, n = 4.6) {
  const ax = Math.abs(x) / r;
  const ay = Math.abs(y) / r;
  const d = Math.pow(Math.pow(ax, n) + Math.pow(ay, n), 1 / n);
  return (d - 1) * r;
}

/** Signed distance to a clean centered geometric rounded "J" glyph */
function sdLetterJ(x, y) {
  // Vertical stem on right side from y=-0.41 to y=0.14 at x=0.12
  const dStem = sdSegment(x, y, 0.12, -0.41, 0.12, 0.14);
  // Bottom U-hook arc centered at (-0.08, 0.14) with radius 0.20, for y >= 0.14
  const cx = -0.08;
  const cy = 0.14;
  const rad = 0.2;
  const dx = x - cx;
  const dy = y - cy;
  let dHook;
  if (dy >= 0) {
    dHook = Math.abs(Math.hypot(dx, dy) - rad);
  } else {
    const dLeft = Math.hypot(x - (cx - rad), y - cy);
    const dRight = Math.hypot(x - (cx + rad), y - cy);
    dHook = Math.min(dLeft, dRight);
  }
  const strokeHalf = 0.11;
  return Math.min(dStem, dHook) - strokeHalf;
}

function samplePixel(u, v) {
  // u, v in [-1, 1]
  const sq = sdSquircle(u, v, 0.92, 4.6);
  if (sq > 0.02) {
    return [0, 0, 0, 0];
  }

  const alpha = 1 - smoothstep(-0.015, 0.015, sq);

  // Base deep Tahoe midnight obsidian-navy
  let r = 8;
  let g = 16;
  let b = 38;

  // Radial Tahoe ocean-blue upper-left dome
  const d1 = Math.hypot((u + 0.34) * 0.9, (v + 0.44) * 0.95);
  const g1 = Math.exp(-d1 * d1 * 2.0);
  r += g1 * 14;
  g += g1 * 116;
  b += g1 * 228;

  // Controlled sky-cyan accent top-right (never clips to white)
  const d2 = Math.hypot((u - 0.45) * 0.95, (v + 0.5) * 1.05);
  const g2 = Math.exp(-d2 * d2 * 2.8);
  r += g2 * 36;
  g += g2 * 138;
  b += g2 * 214;

  // Deep royal sapphire bottom-right depth
  const d3 = Math.hypot((u - 0.3) * 0.85, (v - 0.46) * 0.85);
  const g3 = Math.exp(-d3 * d3 * 1.9);
  r += g3 * 28;
  g += g3 * 64;
  b += g3 * 188;

  // Subtle curved specular glass sheen in top crescent
  const lensD = Math.hypot(u * 0.85, (v + 0.72) * 1.25);
  const lens = smoothstep(0.85, 0.1, lensD) * 0.16;
  r += lens * 195;
  g += lens * 228;
  b += lens * 255;

  // Crisp specular outer glass rim (stronger on top & top-left)
  const rimBand = Math.exp(-Math.pow((sq + 0.036) / 0.028, 2));
  const topBias = clamp(0.45 - v * 0.55 - u * 0.18, 0.18, 1.0);
  const rim = rimBand * topBias * 0.62;
  r += rim * 235;
  g += rim * 246;
  b += rim * 255;

  // Subtle dark outer edge definition for crisp toolbar contrast
  const outerEdge = smoothstep(-0.028, 0.0, sq) * 0.4;
  r *= 1 - outerEdge * 0.5;
  g *= 1 - outerEdge * 0.5;
  b *= 1 - outerEdge * 0.5;

  // Soft drop shadow behind J glyph
  const dShadow = sdLetterJ(u - 0.015, v - 0.05);
  const shadow = (1 - smoothstep(-0.05, 0.13, dShadow)) * 0.48;
  r *= 1 - shadow;
  g *= 1 - shadow;
  b *= 1 - shadow;

  // Crisp luminous pure-white J glyph
  const dJ = sdLetterJ(u, v);
  const jMask = 1 - smoothstep(-0.02, 0.02, dJ);
  if (jMask > 0) {
    const sheen = clamp(0.96 - v * 0.08, 0.88, 1.0);
    const jr = 250 * sheen + 5;
    const jg = 253 * sheen + 2;
    const jb = 255;
    r = r * (1 - jMask) + jr * jMask;
    g = g * (1 - jMask) + jg * jMask;
    b = b * (1 - jMask) + jb * jMask;
  }

  // Luminous glass droplet sparkle accent at upper-left
  const dotD = Math.hypot(u + 0.27, v + 0.31) - 0.082;
  const dotMask = 1 - smoothstep(-0.018, 0.018, dotD);
  if (dotMask > 0) {
    const dr = 175;
    const dg = 234;
    const db = 255;
    r = r * (1 - dotMask * 0.94) + dr * dotMask * 0.94;
    g = g * (1 - dotMask * 0.94) + dg * dotMask * 0.94;
    b = b * (1 - dotMask * 0.94) + db * dotMask * 0.94;
  }

  return [clamp(r / 255) * 255, clamp(g / 255) * 255, clamp(b / 255) * 255, alpha * 255];
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const samples = size <= 32 ? 8 : 4;
  const invSamples = 1 / (samples * samples);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;

      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const px = x + (sx + 0.5) / samples;
          const py = y + (sy + 0.5) / samples;
          const u = (px / size) * 2 - 1;
          const v = (py / size) * 2 - 1;
          const [r, g, b, a] = samplePixel(u, v);
          const w = a / 255;
          sr += r * w;
          sg += g * w;
          sb += b * w;
          sa += a;
        }
      }

      const avgA = sa * invSamples;
      const idx = (y * size + x) * 4;
      if (avgA > 0.5) {
        const wSum = (sa / 255);
        rgba[idx] = Math.round(clamp(sr / wSum / 255) * 255);
        rgba[idx + 1] = Math.round(clamp(sg / wSum / 255) * 255);
        rgba[idx + 2] = Math.round(clamp(sb / wSum / 255) * 255);
        rgba[idx + 3] = Math.round(clamp(avgA / 255) * 255);
      }
    }
  }
  return encodePng(size, size, rgba);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const size of SIZES) {
  const png = renderIcon(size);
  const outPath = path.join(OUT_DIR, `${size}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`Generated ${outPath} (${png.length} bytes)`);
}
