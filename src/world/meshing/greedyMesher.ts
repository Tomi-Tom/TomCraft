import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { BlockFace, FACE_NORMALS } from '../block/blockFace';
import { isSolid, isTransparent, isCrossSprite, isFluid } from '../block/blockRegistry';
import { Chunk, FLUID_LEVEL_MAX } from '../chunk/chunk';
import { createMeshBuffers, emitFaceVerts, emitFaceIndices, type MeshBuffers } from './meshBuffers';
import { hasCustomGeometry, emitCustomBlock } from './customBlockMesher';

export type NeighborChunks = { px?: Chunk; nx?: Chunk; pz?: Chunk; nz?: Chunk };

export interface RawGeometry {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  ao: Float32Array;
  light: Float32Array;
  animTypes: Float32Array;
  tileIndices: Float32Array;
  vertCount: number;
  indexCount: number;
}

const FACES: BlockFace[] = [
  BlockFace.TOP,
  BlockFace.BOTTOM,
  BlockFace.FRONT,
  BlockFace.BACK,
  BlockFace.LEFT,
  BlockFace.RIGHT,
];

/* prettier-ignore */
const FACE_VERTS: Record<BlockFace, number[][]> = {
  [BlockFace.TOP]:    [[0,1,1],[1,1,1],[1,1,0],[0,1,0]],
  [BlockFace.BOTTOM]: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]],
  [BlockFace.FRONT]:  [[0,0,1],[1,0,1],[1,1,1],[0,1,1]],
  [BlockFace.BACK]:   [[1,0,0],[0,0,0],[0,1,0],[1,1,0]],
  [BlockFace.LEFT]:   [[0,0,0],[0,0,1],[0,1,1],[0,1,0]],
  [BlockFace.RIGHT]:  [[1,0,1],[1,0,0],[1,1,0],[1,1,1]],
};

const AO_OFFSETS: Record<BlockFace, number[][][]> = buildAoOffsets();

function buildAoOffsets(): Record<BlockFace, number[][][]> {
  const result: Record<number, number[][][]> = {};
  for (const face of FACES) {
    const n = FACE_NORMALS[face];
    const offsets: number[][][] = [];
    for (const v of FACE_VERTS[face]) offsets.push(computeCornerOffsets(v, n, face));
    result[face] = offsets;
  }
  return result as Record<BlockFace, number[][][]>;
}

function computeCornerOffsets(v: number[], n: number[], face: BlockFace): number[][] {
  const [t1, t2] = getTangents(face);
  const center = [v[0] + n[0] * 0.5, v[1] + n[1] * 0.5, v[2] + n[2] * 0.5];
  const s1dir = sign3(v, center, t1);
  const s2dir = sign3(v, center, t2);
  return [s1dir, s2dir, [s1dir[0] + s2dir[0], s1dir[1] + s2dir[1], s1dir[2] + s2dir[2]]];
}

function sign3(v: number[], c: number[], axis: number[]): number[] {
  const d = (v[0] - c[0]) * axis[0] + (v[1] - c[1]) * axis[1] + (v[2] - c[2]) * axis[2];
  const s = d >= 0 ? 1 : -1;
  return [axis[0] * s, axis[1] * s, axis[2] * s];
}

function getTangents(face: BlockFace): number[][] {
  if (face === BlockFace.TOP || face === BlockFace.BOTTOM)
    return [
      [1, 0, 0],
      [0, 0, 1],
    ];
  if (face === BlockFace.FRONT || face === BlockFace.BACK)
    return [
      [1, 0, 0],
      [0, 1, 0],
    ];
  return [
    [0, 0, 1],
    [0, 1, 0],
  ];
}

function getBlockWithNeighbors(
  chunk: Chunk,
  x: number,
  y: number,
  z: number,
  neighbors?: NeighborChunks,
): BlockType {
  if (x < 0) return neighbors?.nx ? neighbors.nx.getBlock(x + CHUNK_WIDTH, y, z) : BlockType.AIR;
  if (x >= CHUNK_WIDTH)
    return neighbors?.px ? neighbors.px.getBlock(x - CHUNK_WIDTH, y, z) : BlockType.AIR;
  if (z < 0) return neighbors?.nz ? neighbors.nz.getBlock(x, y, z + CHUNK_DEPTH) : BlockType.AIR;
  if (z >= CHUNK_DEPTH)
    return neighbors?.pz ? neighbors.pz.getBlock(x, y, z - CHUNK_DEPTH) : BlockType.AIR;
  return chunk.getBlock(x, y, z);
}

function sameFluidFamily(a: BlockType, b: BlockType): boolean {
  if (a === b) return true;
  const w = (t: BlockType): boolean => t === BlockType.WATER || t === BlockType.FLOWING_WATER;
  const l = (t: BlockType): boolean => t === BlockType.LAVA || t === BlockType.FLOWING_LAVA;
  return (w(a) && w(b)) || (l(a) && l(b));
}

function shouldCull(
  src: BlockType,
  nx: number,
  ny: number,
  nz: number,
  chunk: Chunk,
  neighbors?: NeighborChunks,
  srcX = 0,
  srcY = 0,
  srcZ = 0,
): boolean {
  const neighbor = getBlockWithNeighbors(chunk, nx, ny, nz, neighbors);
  if (neighbor === BlockType.AIR || isCrossSprite(neighbor)) return false;
  if (isFluid(src) && isFluid(neighbor) && sameFluidFamily(src, neighbor)) {
    if (ny === srcY) {
      // Lateral: don't cull if fluid levels differ (visible step)
      const srcLvl = chunk.getFluidLevel(srcX, srcY, srcZ);
      const nbrLvl = getFluidLevelSafe(chunk, nx, ny, nz, neighbors);
      if (srcLvl !== nbrLvl) return false;
    } else if (ny > srcY) {
      // Looking up: don't cull top face if fluid above is partial
      const nbrLvl = getFluidLevelSafe(chunk, nx, ny, nz, neighbors);
      if (nbrLvl > 0 && nbrLvl < FLUID_LEVEL_MAX) return false;
    } else {
      // Looking down: don't cull bottom face if this fluid is partial
      const srcLvl = chunk.getFluidLevel(srcX, srcY, srcZ);
      if (srcLvl > 0 && srcLvl < FLUID_LEVEL_MAX) return false;
    }
    return true;
  }
  if (isTransparent(src) && isTransparent(neighbor) && src === neighbor) return true;
  return isSolid(neighbor) && !isTransparent(neighbor);
}

function getFluidLevelSafe(
  chunk: Chunk,
  x: number,
  y: number,
  z: number,
  nb?: NeighborChunks,
): number {
  if (x >= 0 && x < CHUNK_WIDTH && z >= 0 && z < CHUNK_DEPTH) return chunk.getFluidLevel(x, y, z);
  if (x < 0 && nb?.nx) return nb.nx.getFluidLevel(x + CHUNK_WIDTH, y, z);
  if (x >= CHUNK_WIDTH && nb?.px) return nb.px.getFluidLevel(x - CHUNK_WIDTH, y, z);
  if (z < 0 && nb?.nz) return nb.nz.getFluidLevel(x, y, z + CHUNK_DEPTH);
  if (z >= CHUNK_DEPTH && nb?.pz) return nb.pz.getFluidLevel(x, y, z - CHUNK_DEPTH);
  return 0;
}

function sampleAoCorner(
  x: number,
  y: number,
  z: number,
  n: number[],
  off: number[][],
  chunk: Chunk,
  neighbors?: NeighborChunks,
): number {
  const [s1, s2, cn] = off;
  const b1 = isSolid(
    getBlockWithNeighbors(chunk, x + n[0] + s1[0], y + n[1] + s1[1], z + n[2] + s1[2], neighbors),
  )
    ? 1
    : 0;
  const b2 = isSolid(
    getBlockWithNeighbors(chunk, x + n[0] + s2[0], y + n[1] + s2[1], z + n[2] + s2[2], neighbors),
  )
    ? 1
    : 0;
  const bc = isSolid(
    getBlockWithNeighbors(chunk, x + n[0] + cn[0], y + n[1] + cn[1], z + n[2] + cn[2], neighbors),
  )
    ? 1
    : 0;
  return (3 - b1 - b2 - bc) / 3;
}

const _aoBuffer: number[] = [0, 0, 0, 0];

function sampleAo(
  x: number,
  y: number,
  z: number,
  n: number[],
  offsets: number[][][],
  chunk: Chunk,
  neighbors?: NeighborChunks,
): number[] {
  for (let i = 0; i < 4; i++)
    _aoBuffer[i] = sampleAoCorner(x, y, z, n, offsets[i], chunk, neighbors);
  return _aoBuffer;
}

function fluidH(chunk: Chunk, x: number, y: number, z: number): number {
  const lv = chunk.getFluidLevel(x, y, z);
  return lv <= 0 || lv >= FLUID_LEVEL_MAX ? 1.0 : 0.1 + (lv / FLUID_LEVEL_MAX) * 0.8;
}

function getFluidLevelWithNeighbors(
  chunk: Chunk,
  x: number,
  y: number,
  z: number,
  neighbors?: NeighborChunks,
): number {
  if (x < 0) return neighbors?.nx ? neighbors.nx.getFluidLevel(x + CHUNK_WIDTH, y, z) : 0;
  if (x >= CHUNK_WIDTH)
    return neighbors?.px ? neighbors.px.getFluidLevel(x - CHUNK_WIDTH, y, z) : 0;
  if (z < 0) return neighbors?.nz ? neighbors.nz.getFluidLevel(x, y, z + CHUNK_DEPTH) : 0;
  if (z >= CHUNK_DEPTH)
    return neighbors?.pz ? neighbors.pz.getFluidLevel(x, y, z - CHUNK_DEPTH) : 0;
  return chunk.getFluidLevel(x, y, z);
}

const FLUID_NEIGHBOR_OFFSETS: ReadonlyArray<[number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Average fluid level with horizontal neighbors for smooth top-face height. */
function smoothFluidH(
  chunk: Chunk,
  x: number,
  y: number,
  z: number,
  neighbors?: NeighborChunks,
): number {
  const center = chunk.getFluidLevel(x, y, z);
  if (center <= 0 || center >= FLUID_LEVEL_MAX) return fluidH(chunk, x, y, z);
  let sum = center;
  let count = 1;
  for (const [dx, dz] of FLUID_NEIGHBOR_OFFSETS) {
    const nb = getBlockWithNeighbors(chunk, x + dx, y, z + dz, neighbors);
    if (!isFluid(nb)) continue;
    sum += getFluidLevelWithNeighbors(chunk, x + dx, y, z + dz, neighbors);
    count++;
  }
  const avg = sum / count;
  return 0.1 + (avg / FLUID_LEVEL_MAX) * 0.8;
}

const _fluidVerts: number[][] = [
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
];

function emitFace(
  buf: MeshBuffers,
  x: number,
  y: number,
  z: number,
  face: BlockFace,
  ao: number[],
  block: BlockType,
  h = 1.0,
  blockLight = 0,
  animType = 0,
): void {
  const base = FACE_VERTS[face];
  let verts = base;
  if (h < 1.0) {
    for (let i = 0; i < 4; i++) {
      const v = base[i];
      _fluidVerts[i][0] = v[0];
      _fluidVerts[i][1] = v[1] === 1 ? h : v[1];
      _fluidVerts[i][2] = v[2];
    }
    verts = _fluidVerts;
  }
  emitFaceVerts(buf, x, y, z, face, ao, verts, blockLight, animType);
  emitFaceIndices(buf, ao, block, face);
}

function meshBlock(
  buf: MeshBuffers,
  chunk: Chunk,
  x: number,
  y: number,
  z: number,
  block: BlockType,
  neighbors?: NeighborChunks,
): void {
  if (hasCustomGeometry(block)) {
    emitCustomBlock(buf, x, y, z, block, chunk);
    return;
  }
  const fl = isFluid(block);
  const flH = fl ? smoothFluidH(chunk, x, y, z, neighbors) : 1.0;
  const bl = chunk.getBlockLight(x, y, z);
  const isLeaf =
    block === BlockType.LEAVES_OAK ||
    block === BlockType.LEAVES_BIRCH ||
    block === BlockType.LEAVES_SPRUCE;
  const anim = isLeaf ? 1 : 0;
  for (const face of FACES) {
    const n = FACE_NORMALS[face];
    if (shouldCull(block, x + n[0], y + n[1], z + n[2], chunk, neighbors, x, y, z)) continue;
    const ao = sampleAo(x, y, z, n, AO_OFFSETS[face], chunk, neighbors);
    const useH = fl && flH < 1.0 && face !== BlockFace.BOTTOM;
    emitFace(buf, x, y, z, face, ao, block, useH ? flH : 1.0, bl, anim);
  }
}

function extractRaw(buf: MeshBuffers): RawGeometry {
  return {
    positions: buf.positions.subarray(0, buf.vc * 3),
    normals: buf.normals.subarray(0, buf.vc * 3),
    uvs: buf.uvs.subarray(0, buf.vc * 2),
    colors: buf.colors.subarray(0, buf.vc * 3),
    indices: buf.indices.subarray(0, buf.ic),
    ao: buf.aoArr.subarray(0, buf.vc),
    light: buf.lightArr.subarray(0, buf.vc),
    animTypes: buf.animTypes.subarray(0, buf.vc),
    tileIndices: buf.tileIndices.subarray(0, buf.vc),
    vertCount: buf.vc,
    indexCount: buf.ic,
  };
}

export function greedyMesh(chunk: Chunk, neighbors?: NeighborChunks): RawGeometry {
  const buf = createMeshBuffers();
  for (let y = 0; y < CHUNK_HEIGHT; y++)
    for (let z = 0; z < CHUNK_DEPTH; z++)
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        const block = chunk.getBlock(x, y, z);
        if (block !== BlockType.AIR && !isCrossSprite(block))
          meshBlock(buf, chunk, x, y, z, block, neighbors);
      }
  return extractRaw(buf);
}

/** Separate opaque and transparent (water) geometry for proper depth rendering */
export function greedyMeshSplit(
  chunk: Chunk,
  neighbors?: NeighborChunks,
): { opaque: RawGeometry; water: RawGeometry } {
  const opaqueBuf = createMeshBuffers();
  const waterBuf = createMeshBuffers();
  for (let y = 0; y < CHUNK_HEIGHT; y++)
    for (let z = 0; z < CHUNK_DEPTH; z++)
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        const block = chunk.getBlock(x, y, z);
        if (block === BlockType.AIR || isCrossSprite(block)) continue;
        if (isFluid(block)) {
          meshBlock(waterBuf, chunk, x, y, z, block, neighbors);
        } else {
          meshBlock(opaqueBuf, chunk, x, y, z, block, neighbors);
        }
      }
  return { opaque: extractRaw(opaqueBuf), water: extractRaw(waterBuf) };
}
