/**
 * Generate torch block texture (128x96, cube-net format, 32px tiles).
 * Layout: col 0-3, row 0-2
 *   row 0: [_] [Top] [_] [_]
 *   row 1: [Left] [Front] [Right] [Back]
 *   row 2: [_] [Bottom] [_] [_]
 *
 * Usage: node scripts/gen-torch-texture.mjs
 */
import zlib from 'node:zlib';
import { writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, '../public/assets/textures/blocks/torch.png');

const W = 128, H = 96, S = 32;

function hex(s) {
  const v = parseInt(s.slice(1), 16);
  if (s.length === 7) return [(v >> 16) & 0xFF, (v >> 8) & 0xFF, v & 0xFF, 0xFF];
  return [(v >> 24) & 0xFF, (v >> 16) & 0xFF, (v >> 8) & 0xFF, v & 0xFF];
}

function fillRect(buf, x, y, w, h, color) {
  const [r, g, b, a] = hex(color);
  for (let dy = 0; dy < h; dy++)
    for (let dx = 0; dx < w; dx++) {
      const i = ((y + dy) * W + (x + dx)) * 4;
      buf[i] = r; buf[i+1] = g; buf[i+2] = b; buf[i+3] = a;
    }
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = (c & 1) ? 0xEDB88320 ^ (c >>> 1) : (c >>> 1);
    t[i] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function chunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const d = Buffer.isBuffer(data) ? data : Buffer.from(data);
  const len = Buffer.allocUnsafe(4); len.writeUInt32BE(d.length);
  const crc = Buffer.allocUnsafe(4); crc.writeUInt32BE(crc32(Buffer.concat([t, d])));
  return Buffer.concat([len, t, d, crc]);
}

function encodePNG(pixels, w, h) {
  const sig = Buffer.from([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A]);
  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr.fill(0, 10);
  const raw = Buffer.allocUnsafe(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0;
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4;
      const d = y * (1 + w * 4) + 1 + x * 4;
      raw[d] = pixels[s]; raw[d+1] = pixels[s+1]; raw[d+2] = pixels[s+2]; raw[d+3] = pixels[s+3];
    }
  }
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// Paint a single 32x32 face tile as a torch (stick with flame tip)
function paintTorchFace(buf, tileX, tileY, isSide) {
  // Brown stick body centered
  const stickW = 6, stickH = isSide ? 22 : 6;
  const sx = tileX + Math.floor((S - stickW) / 2);
  const sy = tileY + (isSide ? (S - stickH) : Math.floor((S - stickH) / 2));
  fillRect(buf, sx, sy, stickW, stickH, '#8B5A2B');
  // Lighter left edge
  fillRect(buf, sx, sy, 2, stickH, '#C8903A');
  // Dark right edge
  fillRect(buf, sx + stickW - 2, sy, 2, stickH, '#5A3018');

  if (isSide) {
    // Flame at top: orange/yellow glow
    const fy = sy - 4;
    fillRect(buf, sx - 1, fy + 2, stickW + 2, 4, '#FF8800');
    fillRect(buf, sx, fy, stickW, 2, '#FFCC22');
    fillRect(buf, sx + 1, fy - 1, stickW - 2, 2, '#FFEE66');
  }
}

function paintTopBottom(buf, tileX, tileY) {
  // Small brown square in center (top-down view of stick)
  const sz = 6;
  const sx = tileX + Math.floor((S - sz) / 2);
  const sy = tileY + Math.floor((S - sz) / 2);
  fillRect(buf, sx, sy, sz, sz, '#8B5A2B');
  fillRect(buf, sx, sy, 2, sz, '#C8903A');
}

const pixels = new Uint8Array(W * H * 4); // all transparent

// Top face (col 1, row 0)
paintTopBottom(pixels, S, 0);
// Bottom face (col 1, row 2)
paintTopBottom(pixels, S, S * 2);
// Front face (col 1, row 1)
paintTorchFace(pixels, S, S, true);
// Back face (col 3, row 1)
paintTorchFace(pixels, S * 3, S, true);
// Left face (col 0, row 1)
paintTorchFace(pixels, 0, S, true);
// Right face (col 2, row 1)
paintTorchFace(pixels, S * 2, S, true);

writeFileSync(OUT, encodePNG(pixels, W, H));
console.log('wrote torch.png');
