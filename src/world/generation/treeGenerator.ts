import { BlockType } from '../block/blockType';
import { setVGlobal } from './pendingDecorations';

type V = Uint8Array;
type TreeP = [V, number, number, number, number, number];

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
  const thickEnd = s + Math.floor(h * 0.4);
  for (let y = s + 1; y <= thickEnd; y++) {
    setVGlobal(v, cx, cz, lx, y, lz, w);
    setVGlobal(v, cx, cz, lx + 1, y, lz, w);
    setVGlobal(v, cx, cz, lx, y, lz + 1, w);
    setVGlobal(v, cx, cz, lx + 1, y, lz + 1, w);
  }
  for (let y = thickEnd + 1; y <= s + h; y++) setVGlobal(v, cx, cz, lx, y, lz, w);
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
  for (const [dy, r] of layers) {
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dz * dz > r * r + 1) continue;
        if (r >= 2 && rng01(lx + dx, lz + dz, top + dy, 2) < 0.08) continue;
        setVGlobal(v, cx, cz, lx + dx, top + dy, lz + dz, leaf, true);
      }
  }
}

function roots(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  s: number,
  lz: number,
  w: BlockType,
): void {
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (let i = 0; i < dirs.length; i++) {
    if (rng01(lx, lz, s, 30 + i) < 0.5) continue;
    setVGlobal(v, cx, cz, lx + dirs[i][0], s, lz + dirs[i][1], w);
  }
}

// ─── Oak ─────────────────────────────────────────────────────────────────────

export function placeOakTree(...args: [...TreeP, number]): void {
  const [v, cx, cz, lx, s, lz, h] = args;
  const variant = rng01(lx, lz, s, 0);
  if (variant < 0.15) placeLargeOak(v, cx, cz, lx, s, lz, h + 3);
  else if (variant < 0.35) placeBushyOak(v, cx, cz, lx, s, lz, Math.max(h - 1, 4));
  else placeStdOak(v, cx, cz, lx, s, lz, h);
}

function placeStdOak(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  s: number,
  lz: number,
  h: number,
): void {
  const top = s + h;
  trunk(v, cx, cz, lx, s, lz, h, BlockType.WOOD_OAK);
  const layers: [number, number][] = [
    [-2, 1],
    [-1, 3],
    [0, 3],
    [1, 2],
    [2, 1],
    [3, 1],
  ];
  sphereCanopy(v, cx, cz, lx, top, lz, BlockType.LEAVES_OAK, layers);
}

function placeLargeOak(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  s: number,
  lz: number,
  h: number,
): void {
  thickTrunk(v, cx, cz, lx, s, lz, h, BlockType.WOOD_OAK);
  const top = s + h;
  const layers: [number, number][] = [
    [-3, 2],
    [-2, 3],
    [-1, 4],
    [0, 4],
    [1, 3],
    [2, 2],
    [3, 1],
  ];
  sphereCanopy(v, cx, cz, lx, top, lz, BlockType.LEAVES_OAK, layers);
  roots(v, cx, cz, lx, s, lz, BlockType.WOOD_OAK);
}

function placeBushyOak(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  s: number,
  lz: number,
  h: number,
): void {
  trunk(v, cx, cz, lx, s, lz, h, BlockType.WOOD_OAK);
  const top = s + h;
  const layers: [number, number][] = [
    [-1, 3],
    [0, 3],
    [1, 2],
    [2, 1],
  ];
  sphereCanopy(v, cx, cz, lx, top, lz, BlockType.LEAVES_OAK, layers);
}

// ─── Birch ───────────────────────────────────────────────────────────────────

export function placeBirchTree(...args: [...TreeP, number]): void {
  const [v, cx, cz, lx, s, lz, h] = args;
  const variant = rng01(lx, lz, s, 0);
  if (variant < 0.2) placeTallBirch(v, cx, cz, lx, s, lz, h + 4);
  else placeStdBirch(v, cx, cz, lx, s, lz, h);
}

function placeStdBirch(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  s: number,
  lz: number,
  h: number,
): void {
  trunk(v, cx, cz, lx, s, lz, h, BlockType.WOOD_BIRCH);
  const top = s + h;
  const layers: [number, number][] = [
    [-1, 2],
    [0, 2],
    [1, 2],
    [2, 1],
    [3, 1],
  ];
  sphereCanopy(v, cx, cz, lx, top, lz, BlockType.LEAVES_BIRCH, layers);
}

function placeTallBirch(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  s: number,
  lz: number,
  h: number,
): void {
  trunk(v, cx, cz, lx, s, lz, h, BlockType.WOOD_BIRCH);
  const top = s + h;
  const layers: [number, number][] = [
    [-2, 1],
    [-1, 2],
    [0, 2],
    [1, 2],
    [2, 1],
    [3, 1],
    [4, 1],
  ];
  sphereCanopy(v, cx, cz, lx, top, lz, BlockType.LEAVES_BIRCH, layers);
}

// ─── Spruce ──────────────────────────────────────────────────────────────────

export function placeSpruceTree(...args: [...TreeP, number]): void {
  const [v, cx, cz, lx, s, lz, h] = args;
  const variant = rng01(lx, lz, s, 0);
  if (variant < 0.12) placeMegaSpruce(v, cx, cz, lx, s, lz, h + 6);
  else if (variant < 0.3) placeSlimSpruce(v, cx, cz, lx, s, lz, h);
  else placeStdSpruce(v, cx, cz, lx, s, lz, h);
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

function placeStdSpruce(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  s: number,
  lz: number,
  h: number,
): void {
  trunk(v, cx, cz, lx, s, lz, h, BlockType.WOOD_SPRUCE);
  const sc = Math.min(h / 6, 1.5);
  const layers: [number, number][] = [
    [1, 0],
    [0, 1],
    [-1, 1],
    [-2, Math.round(2 * sc)],
    [-3, Math.round(2 * sc)],
    [-4, Math.round(3 * sc)],
    [-5, Math.round(3 * sc)],
  ];
  if (h >= 8) {
    layers.push([-6, Math.round(3 * sc)], [-7, Math.round(2 * sc)]);
  }
  conicalCanopy(v, cx, cz, lx, s + h, lz, s, layers);
}

function placeMegaSpruce(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  s: number,
  lz: number,
  h: number,
): void {
  thickTrunk(v, cx, cz, lx, s, lz, h, BlockType.WOOD_SPRUCE);
  const layers: [number, number][] = [
    [2, 0],
    [1, 1],
    [0, 1],
    [-1, 2],
    [-2, 2],
    [-3, 3],
    [-4, 3],
    [-5, 4],
    [-6, 4],
    [-7, 4],
    [-8, 3],
  ];
  conicalCanopy(v, cx, cz, lx, s + h, lz, s, layers);
  roots(v, cx, cz, lx, s, lz, BlockType.WOOD_SPRUCE);
}

function placeSlimSpruce(
  v: V,
  cx: number,
  cz: number,
  lx: number,
  s: number,
  lz: number,
  h: number,
): void {
  trunk(v, cx, cz, lx, s, lz, h, BlockType.WOOD_SPRUCE);
  const layers: [number, number][] = [
    [1, 0],
    [0, 1],
    [-1, 1],
    [-2, 1],
    [-3, 2],
    [-4, 2],
    [-5, 1],
  ];
  conicalCanopy(v, cx, cz, lx, s + h, lz, s, layers);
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
    const dx = dir === 0 ? 1 : dir === 1 ? -1 : 0;
    const dz = dir === 2 ? 1 : dir === 3 ? -1 : 0;
    setVGlobal(v, cx, cz, lx + dx, s + 2, lz + dz, BlockType.CACTUS);
    setVGlobal(v, cx, cz, lx + dx, s + 3, lz + dz, BlockType.CACTUS);
  }
}
