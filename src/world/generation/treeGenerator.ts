import { BlockType } from '../block/blockType';
import { setVGlobal } from './pendingDecorations';

type V = Uint8Array;
type P = [V, number, number, number, number, number]; // voxels, cx, cz, lx, s, lz

function treeRng(lx: number, lz: number, surf: number, i: number): number {
  let h = (lx * 374761 + lz * 668265 + surf * 129473 + i * 982451) | 0;
  h = ((h >> 16) ^ h) * 0x45d9f3b;
  h = ((h >> 16) ^ h) * 0x45d9f3b;
  return ((h >> 16) ^ h) & 0xffff;
}
function rng01(lx: number, lz: number, s: number, i: number): number {
  return treeRng(lx, lz, s, i) / 0xffff;
}

function trunk(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  s: number,
  lz: number,
  h: number,
  w: BlockType,
): void {
  for (let y = s + 1; y <= s + h; y++) setVGlobal(v, cx, cz, lx, y, lz, w);
}

function thickTrunk(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  s: number,
  lz: number,
  h: number,
  w: BlockType,
): void {
  const mid = s + Math.floor(h * 0.5),
    taper = s + Math.floor(h * 0.75);
  for (let y = s + 1; y <= mid; y++) {
    setVGlobal(v, cx, cz, lx, y, lz, w);
    setVGlobal(v, cx, cz, lx + 1, y, lz, w);
    setVGlobal(v, cx, cz, lx, y, lz + 1, w);
    setVGlobal(v, cx, cz, lx + 1, y, lz + 1, w);
  }
  for (let y = mid + 1; y <= taper; y++) {
    setVGlobal(v, cx, cz, lx, y, lz, w);
    setVGlobal(v, cx, cz, lx + 1, y, lz, w);
  }
  for (let y = taper + 1; y <= s + h; y++) setVGlobal(v, cx, cz, lx, y, lz, w);
}

function sphereCanopy(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  top: number,
  lz: number,
  leaf: BlockType,
  layers: [number, number][],
): void {
  for (const [dy, r] of layers)
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dz * dz > r * r + 1) continue;
        if (r >= 2 && rng01(lx + dx, lz + dz, top + dy, 2) < 0.08) continue;
        setVGlobal(v, cx, cz, lx + dx, top + dy, lz + dz, leaf, true);
      }
}

function conicalCanopy(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  top: number,
  lz: number,
  s: number,
  layers: [number, number][],
): void {
  for (const [dy, r] of layers) {
    const ly = top + dy;
    if (ly <= s) continue;
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        if (r >= 3 && Math.abs(dx) === r && Math.abs(dz) === r) continue;
        if (
          r >= 2 &&
          (Math.abs(dx) === r || Math.abs(dz) === r) &&
          rng01(lx + dx, lz + dz, ly, 5) < 0.15
        )
          continue;
        setVGlobal(v, cx, cz, lx + dx, ly, lz + dz, BlockType.LEAVES_SPRUCE, true);
      }
  }
}

function thickRoots(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  s: number,
  lz: number,
  w: BlockType,
): void {
  const off = [
    [-1, 0],
    [-1, 1],
    [2, 0],
    [2, 1],
    [0, -1],
    [1, -1],
    [0, 2],
    [1, 2],
  ];
  for (let i = 0; i < off.length; i++) {
    if (rng01(lx, lz, s, 30 + i) < 0.5) continue;
    setVGlobal(v, cx, cz, lx + off[i][0], s, lz + off[i][1], w);
  }
}

// ─── Oak ─────────────────────────────────────────────────────────────────────
export function placeOakTree(...args: [...P, number]): void {
  const [v, cx, cz, lx, s, lz, h] = args;
  const vr = rng01(lx, lz, s, 0);
  if (vr < 0.15) {
    thickTrunk(v, cx, cz, lx, s, lz, h + 3, BlockType.WOOD_OAK);
    const t = s + h + 3;
    sphereCanopy(v, cx, cz, lx, t, lz, BlockType.LEAVES_OAK, [
      [-3, 2],
      [-2, 4],
      [-1, 5],
      [0, 5],
      [1, 4],
      [2, 3],
      [3, 1],
    ]);
    thickRoots(v, cx, cz, lx, s, lz, BlockType.WOOD_OAK);
  } else if (vr < 0.35) {
    trunk(v, cx, cz, lx, s, lz, Math.max(h - 1, 4), BlockType.WOOD_OAK);
    sphereCanopy(v, cx, cz, lx, s + Math.max(h - 1, 4), lz, BlockType.LEAVES_OAK, [
      [-1, 3],
      [0, 3],
      [1, 2],
      [2, 1],
    ]);
  } else {
    trunk(v, cx, cz, lx, s, lz, h, BlockType.WOOD_OAK);
    sphereCanopy(v, cx, cz, lx, s + h, lz, BlockType.LEAVES_OAK, [
      [-2, 1],
      [-1, 3],
      [0, 3],
      [1, 2],
      [2, 1],
      [3, 1],
    ]);
  }
}

// ─── Birch ───────────────────────────────────────────────────────────────────
export function placeBirchTree(...args: [...P, number]): void {
  const [v, cx, cz, lx, s, lz, h] = args;
  const tall = rng01(lx, lz, s, 0) < 0.2;
  const th = tall ? h + 4 : h;
  trunk(v, cx, cz, lx, s, lz, th, BlockType.WOOD_BIRCH);
  const layers: [number, number][] = tall
    ? [
        [-2, 1],
        [-1, 2],
        [0, 2],
        [1, 2],
        [2, 1],
        [3, 1],
        [4, 1],
      ]
    : [
        [-1, 2],
        [0, 2],
        [1, 2],
        [2, 1],
        [3, 1],
      ];
  sphereCanopy(v, cx, cz, lx, s + th, lz, BlockType.LEAVES_BIRCH, layers);
}

// ─── Spruce ──────────────────────────────────────────────────────────────────
export function placeSpruceTree(...args: [...P, number]): void {
  const [v, cx, cz, lx, s, lz, h] = args;
  const vr = rng01(lx, lz, s, 0);
  if (vr < 0.12) {
    const mh = h + 6;
    thickTrunk(v, cx, cz, lx, s, lz, mh, BlockType.WOOD_SPRUCE);
    conicalCanopy(v, cx, cz, lx, s + mh, lz, s, [
      [2, 0],
      [1, 1],
      [0, 2],
      [-1, 2],
      [-2, 3],
      [-3, 3],
      [-4, 4],
      [-5, 4],
      [-6, 5],
      [-7, 5],
      [-8, 4],
      [-9, 3],
    ]);
    thickRoots(v, cx, cz, lx, s, lz, BlockType.WOOD_SPRUCE);
  } else if (vr < 0.3) {
    trunk(v, cx, cz, lx, s, lz, h, BlockType.WOOD_SPRUCE);
    conicalCanopy(v, cx, cz, lx, s + h, lz, s, [
      [1, 0],
      [0, 1],
      [-1, 1],
      [-2, 1],
      [-3, 2],
      [-4, 2],
      [-5, 1],
    ]);
  } else {
    trunk(v, cx, cz, lx, s, lz, h, BlockType.WOOD_SPRUCE);
    const sc = Math.min(h / 6, 1.5);
    const ly: [number, number][] = [
      [1, 0],
      [0, 1],
      [-1, 1],
      [-2, Math.round(2 * sc)],
      [-3, Math.round(2 * sc)],
      [-4, Math.round(3 * sc)],
      [-5, Math.round(3 * sc)],
    ];
    if (h >= 8) ly.push([-6, Math.round(3 * sc)], [-7, Math.round(2 * sc)]);
    conicalCanopy(v, cx, cz, lx, s + h, lz, s, ly);
  }
}

// ─── Cactus ──────────────────────────────────────────────────────────────────
export function placeCactus(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  s: number,
  lz: number,
  h: number,
): void {
  for (let dy = 1; dy <= h; dy++) setVGlobal(v, cx, cz, lx, s + dy, lz, BlockType.CACTUS);
  if (h >= 3 && rng01(lx, lz, s, 6) < 0.4) {
    const dir = treeRng(lx, lz, s, 7) % 4;
    const dx = dir === 0 ? 1 : dir === 1 ? -1 : 0,
      dz = dir === 2 ? 1 : dir === 3 ? -1 : 0;
    setVGlobal(v, cx, cz, lx + dx, s + 2, lz + dz, BlockType.CACTUS);
    setVGlobal(v, cx, cz, lx + dx, s + 3, lz + dz, BlockType.CACTUS);
  }
}
