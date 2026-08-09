/**
 * @file treeGenerator.ts
 * @description Oak, birch, spruce and cactus placement with trunk, canopy and root shape variants
 * @author Tomi-Tom
 */

import { BlockType } from '../block/blockType';
import { setVGlobal } from './pendingDecorations';

type V = Uint8Array;
type P = [V, number, number, number, number, number]; // voxels, cx, cz, lx, s, lz
type L = [number, number][]; // canopy layers

function treeRng(lx: number, lz: number, surf: number, i: number): number {
  let h = (lx * 374761 + lz * 668265 + surf * 129473 + i * 982451) | 0;
  h = ((h >> 16) ^ h) * 0x45d9f3b;
  h = ((h >> 16) ^ h) * 0x45d9f3b;
  return ((h >> 16) ^ h) & 0xffff;
}
function rng01(lx: number, lz: number, s: number, i: number): number {
  return treeRng(lx, lz, s, i) / 0xffff;
}

const CORNERS = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
];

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
  const t1 = s + Math.floor(h * 0.75),
    t2 = s + Math.floor(h * 0.9);
  for (let y = s + 1; y <= t1; y++)
    for (const [dx, dz] of CORNERS) setVGlobal(v, cx, cz, lx + dx, y, lz + dz, w);
  const drop = treeRng(lx, lz, s, 20) % 4;
  for (let y = t1 + 1; y <= t2; y++)
    for (let c = 0; c < 4; c++) {
      if (c !== drop) setVGlobal(v, cx, cz, lx + CORNERS[c][0], y, lz + CORNERS[c][1], w);
    }
  const keep = drop ^ 3;
  for (let y = t2 + 1; y <= s + h; y++)
    setVGlobal(v, cx, cz, lx + CORNERS[keep][0], y, lz + CORNERS[keep][1], w);
}

function sphereCanopy(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  top: number,
  lz: number,
  leaf: BlockType,
  layers: L,
  offX = 0,
  offZ = 0,
): void {
  for (const [dy, r] of layers)
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        if ((dx - offX) ** 2 + (dz - offZ) ** 2 > r * r + 1) continue;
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
  layers: L,
  offX = 0,
  offZ = 0,
): void {
  for (const [dy, r] of layers) {
    const ly = top + dy;
    if (ly <= s) continue;
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        const d = (dx - offX) ** 2 + (dz - offZ) ** 2;
        if (r >= 3 && d >= r * r) continue;
        if (r >= 2 && d >= (r - 0.5) ** 2 && rng01(lx + dx, lz + dz, ly, 5) < 0.15) continue;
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
const THICK_OAK_L: L = [
  [-3, 2],
  [-2, 4],
  [-1, 5],
  [0, 5],
  [1, 4],
  [2, 3],
  [3, 1],
];
const BUSHY_OAK_L: L = [
  [-1, 3],
  [0, 3],
  [1, 2],
  [2, 1],
];
const STD_OAK_L: L = [
  [-2, 1],
  [-1, 3],
  [0, 3],
  [1, 2],
  [2, 1],
  [3, 1],
];

export function placeOakTree(...args: [...P, number]): void {
  const [v, cx, cz, lx, s, lz, h] = args;
  const vr = rng01(lx, lz, s, 0);
  if (vr < 0.15) {
    thickTrunk(v, cx, cz, lx, s, lz, h + 3, BlockType.WOOD_OAK);
    sphereCanopy(v, cx, cz, lx, s + h + 3, lz, BlockType.LEAVES_OAK, THICK_OAK_L, 0.5, 0.5);
    thickRoots(v, cx, cz, lx, s, lz, BlockType.WOOD_OAK);
  } else if (vr < 0.35) {
    const th = Math.max(h - 1, 4);
    trunk(v, cx, cz, lx, s, lz, th, BlockType.WOOD_OAK);
    sphereCanopy(v, cx, cz, lx, s + th, lz, BlockType.LEAVES_OAK, BUSHY_OAK_L);
  } else {
    trunk(v, cx, cz, lx, s, lz, h, BlockType.WOOD_OAK);
    sphereCanopy(v, cx, cz, lx, s + h, lz, BlockType.LEAVES_OAK, STD_OAK_L);
  }
}

// ─── Birch ───────────────────────────────────────────────────────────────────
const TALL_BIRCH_L: L = [
  [-2, 1],
  [-1, 2],
  [0, 2],
  [1, 2],
  [2, 1],
  [3, 1],
  [4, 1],
];
const STD_BIRCH_L: L = [
  [-1, 2],
  [0, 2],
  [1, 2],
  [2, 1],
  [3, 1],
];

export function placeBirchTree(...args: [...P, number]): void {
  const [v, cx, cz, lx, s, lz, h] = args;
  const tall = rng01(lx, lz, s, 0) < 0.2;
  const th = tall ? h + 4 : h;
  trunk(v, cx, cz, lx, s, lz, th, BlockType.WOOD_BIRCH);
  sphereCanopy(
    v,
    cx,
    cz,
    lx,
    s + th,
    lz,
    BlockType.LEAVES_BIRCH,
    tall ? TALL_BIRCH_L : STD_BIRCH_L,
  );
}

// ─── Spruce ──────────────────────────────────────────────────────────────────
const MEGA_SPRUCE_L: L = [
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
];
const MED_SPRUCE_L: L = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-2, 1],
  [-3, 2],
  [-4, 2],
  [-5, 1],
];

export function placeSpruceTree(...args: [...P, number]): void {
  const [v, cx, cz, lx, s, lz, h] = args;
  const vr = rng01(lx, lz, s, 0);
  if (vr < 0.12) {
    thickTrunk(v, cx, cz, lx, s, lz, h + 6, BlockType.WOOD_SPRUCE);
    conicalCanopy(v, cx, cz, lx, s + h + 6, lz, s, MEGA_SPRUCE_L, 0.5, 0.5);
    thickRoots(v, cx, cz, lx, s, lz, BlockType.WOOD_SPRUCE);
  } else if (vr < 0.3) {
    trunk(v, cx, cz, lx, s, lz, h, BlockType.WOOD_SPRUCE);
    conicalCanopy(v, cx, cz, lx, s + h, lz, s, MED_SPRUCE_L);
  } else {
    trunk(v, cx, cz, lx, s, lz, h, BlockType.WOOD_SPRUCE);
    const sc = Math.min(h / 6, 1.5);
    const ly: L = [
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

// Re-export biome-specific trees from dedicated module
export {
  placeJungleTree,
  placeSavannaTree,
  placeSwampTree,
  placeMushroomTree,
} from './biomeTreeGenerator';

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
    const dx = dir === 0 ? 1 : dir === 1 ? -1 : 0;
    const dz = dir === 2 ? 1 : dir === 3 ? -1 : 0;
    setVGlobal(v, cx, cz, lx + dx, s + 2, lz + dz, BlockType.CACTUS);
    setVGlobal(v, cx, cz, lx + dx, s + 3, lz + dz, BlockType.CACTUS);
  }
}
