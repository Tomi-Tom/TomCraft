import { BlockType } from '../block/blockType';
import { setV, setVIfAir } from './helpers';

/** Place an oak tree trunk and rounded canopy. */
export function placeOakTree(
  voxels: Uint8Array, lx: number, surf: number, lz: number, height: number,
): void {
  const top = surf + height;
  for (let y = surf + 1; y <= top; y++) setV(voxels, lx, y, lz, BlockType.WOOD_OAK);
  placeRoundedCanopy(voxels, lx, top, lz, BlockType.LEAVES_OAK);
}

/** Place a birch tree trunk and rounded canopy. */
export function placeBirchTree(
  voxels: Uint8Array, lx: number, surf: number, lz: number, height: number,
): void {
  const top = surf + height;
  for (let y = surf + 1; y <= top; y++) setV(voxels, lx, y, lz, BlockType.WOOD_BIRCH);
  placeRoundedCanopy(voxels, lx, top, lz, BlockType.LEAVES_BIRCH);
}

/** Rounded canopy used by oak and birch trees. */
function placeRoundedCanopy(
  voxels: Uint8Array, lx: number, top: number, lz: number, leaf: BlockType,
): void {
  for (let dy = -1; dy <= 2; dy++) {
    const r = dy >= 1 ? 1 : 2;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) === r && Math.abs(dz) === r) continue;
        setVIfAir(voxels, lx + dx, top + dy, lz + dz, leaf);
      }
    }
  }
}

/** Place a spruce tree with conical canopy. */
export function placeSpruceTree(
  voxels: Uint8Array, lx: number, surf: number, lz: number, height: number,
): void {
  const top = surf + height;
  for (let y = surf + 1; y <= top; y++) setV(voxels, lx, y, lz, BlockType.WOOD_SPRUCE);
  placeConicalCanopy(voxels, lx, top, lz, surf);
}

/** Conical canopy for spruce trees. */
function placeConicalCanopy(
  voxels: Uint8Array, lx: number, top: number, lz: number, surf: number,
): void {
  const layers: [number, number][] = [
    [1, 0], [0, 1], [-1, 1], [-2, 2], [-3, 2], [-4, 3], [-5, 3],
  ];
  for (const [dy, r] of layers) {
    const ly = top + dy;
    if (ly <= surf) continue;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (r >= 3 && Math.abs(dx) === r && Math.abs(dz) === r) continue;
        setVIfAir(voxels, lx + dx, ly, lz + dz, BlockType.LEAVES_SPRUCE);
      }
    }
  }
}

/** Place a desert cactus column. */
export function placeCactus(
  voxels: Uint8Array, lx: number, surf: number, lz: number, height: number,
): void {
  for (let dy = 1; dy <= height; dy++) {
    setV(voxels, lx, surf + dy, lz, BlockType.CACTUS);
  }
}
