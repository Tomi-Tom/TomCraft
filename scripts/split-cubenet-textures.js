#!/usr/bin/env node
/**
 * split-cubenet-textures.js
 *
 * Reads existing cube-net PNGs (64×48, S=16) and splits each face into
 * individual 16×16 PNG files for the new flat atlas system.
 *
 * Cube-net layout:
 *   col:  0     1     2     3
 *   row 0:      [Top ]
 *   row 1: [Lt] [Fr]  [Rt]  [Bk]
 *   row 2:      [Bot]
 *
 * Output naming: {block}_top.png, {block}_bottom.png, {block}_side.png
 * For blocks with all faces identical: {block}.png (single file)
 * For cross-sprites: {block}.png (front face only)
 */

import zlib from 'zlib';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC_DIR = path.join(__dirname, '..', 'public', 'assets', 'textures', 'blocks');
const OUT_DIR = path.join(__dirname, '..', 'public', 'assets', 'textures', 'faces');

const S = 16; // face tile size in cube-net PNGs

// ── PNG decoder (minimal, RGBA only) ──

function decodePNG(buf) {
  // Skip 8-byte signature
  let pos = 8;
  let width = 0, height = 0;
  const idatChunks = [];

  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos); pos += 4;
    const type = buf.toString('ascii', pos, pos + 4); pos += 4;
    const data = buf.subarray(pos, pos + len); pos += len;
    pos += 4; // skip CRC

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    }
  }

  const compressed = Buffer.concat(idatChunks);
  const raw = zlib.inflateSync(compressed);

  const pixels = new Uint8Array(width * height * 4);
  const stride = 1 + width * 4;
  for (let y = 0; y < height; y++) {
    // Skip filter byte (we only handle filter 0 = None for simplicity)
    for (let x = 0; x < width; x++) {
      const si = y * stride + 1 + x * 4;
      const di = (y * width + x) * 4;
      pixels[di] = raw[si];
      pixels[di + 1] = raw[si + 1];
      pixels[di + 2] = raw[si + 2];
      pixels[di + 3] = raw[si + 3];
    }
  }
  return { width, height, pixels };
}

// ── PNG encoder ──

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function encodePNG(pixels, W, H) {
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 4)] = 0;
    for (let x = 0; x < W; x++) {
      const s = (y * W + x) * 4;
      const d = y * (1 + W * 4) + 1 + x * 4;
      raw[d] = pixels[s]; raw[d+1] = pixels[s+1]; raw[d+2] = pixels[s+2]; raw[d+3] = pixels[s+3];
    }
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  function chunk(type, data) {
    const t = Buffer.from(type, 'ascii');
    const d = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const len = Buffer.alloc(4); len.writeUInt32BE(d.length);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, d])));
    return Buffer.concat([len, t, d, crc]);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr.fill(0, 10);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0)),
  ]);
}

function extractFace(pixels, srcW, netCol, netRow) {
  const face = new Uint8Array(S * S * 4);
  const ox = netCol * S, oy = netRow * S;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const si = ((oy + y) * srcW + (ox + x)) * 4;
    const di = (y * S + x) * 4;
    face[di] = pixels[si]; face[di+1] = pixels[si+1]; face[di+2] = pixels[si+2]; face[di+3] = pixels[si+3];
  }
  return face;
}

function facesEqual(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function faceIsEmpty(face) {
  for (let i = 3; i < face.length; i += 4) if (face[i] > 0) return false;
  return true;
}

// ── Process all cube-nets ──

fs.mkdirSync(OUT_DIR, { recursive: true });

// Face positions in cube-net: [netCol, netRow]
const FACE_POS = {
  top:    [1, 0],
  left:   [0, 1],
  front:  [1, 1],
  right:  [2, 1],
  back:   [3, 1],
  bottom: [1, 2],
};

let totalFaces = 0;
const manifest = []; // { block, faces: { top, bottom, front, back, left, right } }

for (const file of fs.readdirSync(SRC_DIR).sort()) {
  if (!file.endsWith('.png')) continue;
  const filePath = path.join(SRC_DIR, file);
  if (!fs.statSync(filePath).isFile()) continue;

  const block = file.replace('.png', '');
  const buf = fs.readFileSync(filePath);
  const { width, height, pixels } = decodePNG(buf);

  // Check if it's a cube-net (4S × 3S)
  if (width !== S * 4 || height !== S * 3) {
    console.log(`  skip ${file} (${width}×${height}, not cube-net)`);
    continue;
  }

  // Extract all 6 faces
  const faces = {};
  for (const [name, [col, row]] of Object.entries(FACE_POS)) {
    faces[name] = extractFace(pixels, width, col, row);
  }

  // Check if front face is a cross-sprite (left/right/back are empty)
  const isCross = faceIsEmpty(faces.top) && faceIsEmpty(faces.left) && faceIsEmpty(faces.bottom);

  if (isCross) {
    // Cross sprite: just save the front face
    const outFile = `${block}.png`;
    fs.writeFileSync(path.join(OUT_DIR, outFile), encodePNG(faces.front, S, S));
    manifest.push({ block, type: 'cross', face: outFile });
    totalFaces++;
    continue;
  }

  // Check which faces are unique
  const allSides = [faces.front, faces.back, faces.left, faces.right];
  const sidesAllSame = allSides.every(f => facesEqual(f, faces.front));
  const topSameAsSide = facesEqual(faces.top, faces.front);
  const botSameAsSide = facesEqual(faces.bottom, faces.front);
  const topSameAsBot = facesEqual(faces.top, faces.bottom);

  const entry = { block, type: 'cube', faces: {} };

  if (topSameAsSide && botSameAsSide && sidesAllSame) {
    // All faces identical → single texture
    const outFile = `${block}.png`;
    fs.writeFileSync(path.join(OUT_DIR, outFile), encodePNG(faces.front, S, S));
    entry.faces = { all: outFile };
    totalFaces++;
  } else if (sidesAllSame && topSameAsBot) {
    // Top=bottom different from sides
    const topFile = `${block}_top.png`;
    const sideFile = `${block}_side.png`;
    fs.writeFileSync(path.join(OUT_DIR, topFile), encodePNG(faces.top, S, S));
    fs.writeFileSync(path.join(OUT_DIR, sideFile), encodePNG(faces.front, S, S));
    entry.faces = { top: topFile, bottom: topFile, side: sideFile };
    totalFaces += 2;
  } else if (sidesAllSame) {
    // Top, bottom, sides all different
    const topFile = `${block}_top.png`;
    const botFile = `${block}_bottom.png`;
    const sideFile = `${block}_side.png`;
    fs.writeFileSync(path.join(OUT_DIR, topFile), encodePNG(faces.top, S, S));
    fs.writeFileSync(path.join(OUT_DIR, botFile), encodePNG(faces.bottom, S, S));
    fs.writeFileSync(path.join(OUT_DIR, sideFile), encodePNG(faces.front, S, S));
    entry.faces = { top: topFile, bottom: botFile, side: sideFile };
    totalFaces += 3;
  } else {
    // Fully unique faces (like crafting_table)
    for (const [name, face] of Object.entries(faces)) {
      const outFile = `${block}_${name}.png`;
      fs.writeFileSync(path.join(OUT_DIR, outFile), encodePNG(face, S, S));
      entry.faces[name] = outFile;
      totalFaces++;
    }
  }

  manifest.push(entry);
}

// Write manifest
fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));

console.log(`\n✓ ${totalFaces} face textures extracted to ${OUT_DIR}`);
console.log(`  ${manifest.length} blocks processed`);
