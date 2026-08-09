/**
 * @file biomeTreeGenerator.ts
 * @description Jungle, savanna, swamp and mushroom tree shapes written into chunk voxel buffers
 * @author Tomi-Tom
 */

import { BlockType } from '../block/blockType';
import { setVGlobal } from './pendingDecorations';

type V = Uint8Array;
type L = [number, number][];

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
  const CORNERS = [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ];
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

// ─── Jungle ─────────────────────────────────────────────────────────────────
const JUNGLE_L: L = [
  [-4, 2],
  [-3, 4],
  [-2, 5],
  [-1, 6],
  [0, 6],
  [1, 5],
  [2, 3],
  [3, 1],
];

export function placeJungleTree(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  s: number,
  lz: number,
  h: number,
): void {
  thickTrunk(v, cx, cz, lx, s, lz, h, BlockType.WOOD_OAK);
  sphereCanopy(v, cx, cz, lx, s + h, lz, BlockType.LEAVES_OAK, JUNGLE_L, 0.5, 0.5);
  thickRoots(v, cx, cz, lx, s, lz, BlockType.WOOD_OAK);
  for (let dy = -2; dy >= -5; dy--)
    for (let dz = -3; dz <= 3; dz += 3)
      for (let dx = -3; dx <= 3; dx += 3) {
        if (rng01(lx + dx, lz + dz, s + h + dy, 40) < 0.5) continue;
        setVGlobal(v, cx, cz, lx + dx, s + h + dy, lz + dz, BlockType.LEAVES_OAK, true);
      }
}

// ─── Savanna ────────────────────────────────────────────────────────────────
const SAVANNA_L: L = [
  [0, 5],
  [1, 4],
];

export function placeSavannaTree(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  s: number,
  lz: number,
  h: number,
): void {
  const offX = (treeRng(lx, lz, s, 10) % 3) - 1;
  const offZ = (treeRng(lx, lz, s, 11) % 3) - 1;
  for (let y = s + 1; y <= s + h; y++) {
    const ox = y > s + h - 2 ? offX : 0;
    const oz = y > s + h - 2 ? offZ : 0;
    setVGlobal(v, cx, cz, lx + ox, y, lz + oz, BlockType.WOOD_OAK);
  }
  sphereCanopy(v, cx, cz, lx + offX, s + h, lz + offZ, BlockType.LEAVES_OAK, SAVANNA_L);
}

// ─── Swamp ──────────────────────────────────────────────────────────────────
const SWAMP_L: L = [
  [-1, 3],
  [0, 3],
  [1, 2],
  [2, 1],
];

export function placeSwampTree(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  s: number,
  lz: number,
  h: number,
): void {
  trunk(v, cx, cz, lx, s, lz, h, BlockType.WOOD_OAK);
  sphereCanopy(v, cx, cz, lx, s + h, lz, BlockType.LEAVES_OAK, SWAMP_L);
  for (let dz = -2; dz <= 2; dz += 2)
    for (let dx = -2; dx <= 2; dx += 2) {
      if (rng01(lx + dx, lz + dz, s, 50) < 0.4) continue;
      for (let dy = -1; dy >= -3; dy--)
        setVGlobal(v, cx, cz, lx + dx, s + h + dy - 1, lz + dz, BlockType.LEAVES_OAK, true);
    }
}

// ─── Mushroom ───────────────────────────────────────────────────────────────
export function placeMushroomTree(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  s: number,
  lz: number,
  h: number,
): void {
  trunk(v, cx, cz, lx, s, lz, h, BlockType.WOOD_BIRCH);
  const isRed = rng01(lx, lz, s, 0) < 0.6;
  const cap = isRed ? BlockType.TERRACOTTA : BlockType.PODZOL;
  const r = isRed ? 3 : 2;
  const top = s + h;
  for (let dz = -r; dz <= r; dz++)
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dz * dz > r * r + 1) continue;
      setVGlobal(v, cx, cz, lx + dx, top, lz + dz, cap, true);
      if (isRed) setVGlobal(v, cx, cz, lx + dx, top + 1, lz + dz, cap, true);
    }
}
