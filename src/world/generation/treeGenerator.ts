import { BlockType } from '../block/blockType';
import { setVGlobal } from './pendingDecorations';

export function placeOakTree(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  lx: number,
  surf: number,
  lz: number,
  height: number,
): void {
  const top = surf + height;
  for (let y = surf + 1; y <= top; y++) setVGlobal(voxels, cx, cz, lx, y, lz, BlockType.WOOD_OAK);
  placeRoundedCanopy(voxels, cx, cz, lx, top, lz, BlockType.LEAVES_OAK);
}

export function placeBirchTree(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  lx: number,
  surf: number,
  lz: number,
  height: number,
): void {
  const top = surf + height;
  for (let y = surf + 1; y <= top; y++) setVGlobal(voxels, cx, cz, lx, y, lz, BlockType.WOOD_BIRCH);
  placeRoundedCanopy(voxels, cx, cz, lx, top, lz, BlockType.LEAVES_BIRCH);
}

function placeRoundedCanopy(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  lx: number,
  top: number,
  lz: number,
  leaf: BlockType,
): void {
  for (let dy = -1; dy <= 2; dy++) {
    const r = dy >= 1 ? 1 : 2;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) === r && Math.abs(dz) === r) continue;
        setVGlobal(voxels, cx, cz, lx + dx, top + dy, lz + dz, leaf, true);
      }
    }
  }
}

export function placeSpruceTree(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  lx: number,
  surf: number,
  lz: number,
  height: number,
): void {
  const top = surf + height;
  for (let y = surf + 1; y <= top; y++)
    setVGlobal(voxels, cx, cz, lx, y, lz, BlockType.WOOD_SPRUCE);
  placeConicalCanopy(voxels, cx, cz, lx, top, lz, surf);
}

function placeConicalCanopy(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  lx: number,
  top: number,
  lz: number,
  surf: number,
): void {
  const layers: [number, number][] = [
    [1, 0],
    [0, 1],
    [-1, 1],
    [-2, 2],
    [-3, 2],
    [-4, 3],
    [-5, 3],
  ];
  for (const [dy, r] of layers) {
    const ly = top + dy;
    if (ly <= surf) continue;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (r >= 3 && Math.abs(dx) === r && Math.abs(dz) === r) continue;
        setVGlobal(voxels, cx, cz, lx + dx, ly, lz + dz, BlockType.LEAVES_SPRUCE, true);
      }
    }
  }
}

export function placeCactus(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  lx: number,
  surf: number,
  lz: number,
  height: number,
): void {
  for (let dy = 1; dy <= height; dy++) {
    setVGlobal(voxels, cx, cz, lx, surf + dy, lz, BlockType.CACTUS);
  }
}
