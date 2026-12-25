// Project-specific minimalist Muji-style app icon for make-ten (sage green + warm paper 10 frame).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function clamp01(v) {
  return v < 0 ? 0 : (v > 1 ? 1 : v);
}

function mix(bg, fg, alpha) {
  const a = clamp01(alpha);
  return [
    Math.round(bg[0] + (fg[0] - bg[0]) * a),
    Math.round(bg[1] + (fg[1] - bg[1]) * a),
    Math.round(bg[2] + (fg[2] - bg[2]) * a)
  ];
}

function sdRoundedBox(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - hw + r;
  const dy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

function sdSegment(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1, vy = y2 - y1;
  const wx = px - x1, wy = py - y1;
  const c1 = vx * wx + vy * wy;
  if (c1 <= 0) return Math.hypot(px - x1, py - y1);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return Math.hypot(px - x2, py - y2);
  const t = c1 / c2;
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

const BG = [0x35, 0x5e, 0x4d];       // calm sage green
const PAPER = [0xf4, 0xf1, 0xea];    // warm paper
const MUTED = [0xc9, 0xd8, 0xd0];    // soft grid highlight

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const aa = 1.4 / n;
  for (let y = 0; y < n; y++) {
    const rowOffset = y * (n * 3 + 1);
    data[rowOffset] = 0;
    const py = (y + 0.5) / n;
    for (let x = 0; x < n; x++) {
      const px = (x + 0.5) / n;
      let col = BG;

      // Subtle outer selection rectangle
      const outer = sdRoundedBox(px, py, 0.5, 0.5, 0.34, 0.25, 0.065);
      const border = Math.abs(outer) - 0.018;
      if (border < aa) col = mix(col, MUTED, (aa - border) / (2 * aa));

      // Two warm paper rounded tiles side by side inside the selection box
      const tileL = sdRoundedBox(px, py, 0.34, 0.5, 0.115, 0.145, 0.032);
      const tileR = sdRoundedBox(px, py, 0.66, 0.5, 0.115, 0.145, 0.032);
      const tileDist = Math.min(tileL, tileR);
      if (tileDist < aa) col = mix(col, PAPER, (aa - tileDist) / (2 * aa));

      // Clean geometric "1" on left tile
      const s1 = sdSegment(px, py, 0.352, 0.415, 0.352, 0.585) - 0.019;
      const s1top = sdSegment(px, py, 0.312, 0.448, 0.352, 0.415) - 0.017;
      const oneDist = Math.min(s1, s1top);
      if (oneDist < aa) col = mix(col, BG, (aa - oneDist) / (2 * aa));

      // Clean geometric "0" on right tile
      const zeroOuter = sdRoundedBox(px, py, 0.66, 0.5, 0.056, 0.084, 0.052);
      const zeroDist = Math.abs(zeroOuter) - 0.018;
      if (zeroDist < aa) col = mix(col, BG, (aa - zeroDist) / (2 * aa));

      // Quiet corner dots implying surrounding grid
      const dotR = 0.021;
      for (const [dx, dy] of [[0.24, 0.16], [0.5, 0.16], [0.76, 0.16], [0.24, 0.84], [0.5, 0.84], [0.76, 0.84]]) {
        const dd = Math.hypot(px - dx, py - dy) - dotR;
        if (dd < aa) col = mix(col, MUTED, ((aa - dd) / (2 * aa)) * 0.45);
      }

      const p = rowOffset + 1 + x * 3;
      data[p] = col[0];
      data[p + 1] = col[1];
      data[p + 2] = col[2];
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated minimalist make-ten icons (180, 192, 512).');
