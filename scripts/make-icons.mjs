// Pure-Node zero-dependency PNG icon generator for Codr PWA & iPad Home Screen.
// Renders anti-aliased gradient background + `</>` vector strokes via SDF math.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', deflateSync(raw, { level: 9 })), pngChunk('IEND', Buffer.alloc(0))]);
}

function distSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / (vx * vx + vy * vy)));
  const dx = px - (ax + t * vx);
  const dy = py - (ay + t * vy);
  return Math.hypot(dx, dy);
}

function distRoundedBox(px, py, half, radius) {
  const qx = Math.abs(px) - (half - radius);
  const qy = Math.abs(py) - (half - radius);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function renderIcon(size, radiusRatio, glyphScale) {
  const rgba = Buffer.alloc(size * size * 4);
  const half = size / 2;
  const radius = size * radiusRatio;

  // Map 64x64 viewBox coordinates into icon space centered with glyphScale
  const toPx = (v) => half + ((v - 32) / 64) * size * glyphScale;
  const segsWhite = [
    [toPx(24), toPx(22), toPx(13), toPx(32)],
    [toPx(13), toPx(32), toPx(24), toPx(42)],
    [toPx(40), toPx(22), toPx(51), toPx(32)],
    [toPx(51), toPx(32), toPx(40), toPx(42)],
  ];
  const segSlash = [toPx(35), toPx(18), toPx(29), toPx(46)];
  const whiteHalfW = (4.5 / 64) * size * glyphScale * 0.5;
  const slashHalfW = (4.0 / 64) * size * glyphScale * 0.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;

      // Background rounded rect alpha
      const bgAlpha = radius > 0 ? clamp01(0.5 - distRoundedBox(px - half, py - half, half, radius)) : 1;

      // Indigo (#6366f1) -> Sky (#0ea5e9) diagonal gradient
      const g = clamp01((px + py) / (2 * size));
      let r = 99 + (14 - 99) * g;
      let gr = 102 + (165 - 102) * g;
      let b = 241 + (233 - 241) * g;

      // Slash stroke (#c7d2fe)
      const ds = distSegment(px, py, segSlash[0], segSlash[1], segSlash[2], segSlash[3]) - slashHalfW;
      const slashA = clamp01(0.5 - ds);
      if (slashA > 0) {
        r = r * (1 - slashA) + 199 * slashA;
        gr = gr * (1 - slashA) + 210 * slashA;
        b = b * (1 - slashA) + 254 * slashA;
      }

      // Chevrons (#ffffff)
      let dMin = Infinity;
      for (const s of segsWhite) {
        const d = distSegment(px, py, s[0], s[1], s[2], s[3]);
        if (d < dMin) dMin = d;
      }
      const whiteA = clamp01(0.5 - (dMin - whiteHalfW));
      if (whiteA > 0) {
        r = r * (1 - whiteA) + 255 * whiteA;
        gr = gr * (1 - whiteA) + 255 * whiteA;
        b = b * (1 - whiteA) + 255 * whiteA;
      }

      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(r);
      rgba[idx + 1] = Math.round(gr);
      rgba[idx + 2] = Math.round(b);
      rgba[idx + 3] = Math.round(bgAlpha * 255);
    }
  }

  return encodePng(size, size, rgba);
}

const outDir = resolve('public/icons');
mkdirSync(outDir, { recursive: true });

const SPECS = [
  ['icon-192.png', 192, 0.22, 0.92],
  ['icon-512.png', 512, 0.22, 0.92],
  ['icon-maskable-512.png', 512, 0, 0.72],
  ['apple-touch-icon.png', 180, 0, 0.88],
];

for (const [name, size, rad, scale] of SPECS) {
  const dest = resolve(outDir, name);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, renderIcon(size, rad, scale));
  console.log(`wrote public/icons/${name}`);
}
