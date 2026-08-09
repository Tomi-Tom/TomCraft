/**
 * @file meshBuffers.ts
 * @description Growable, reusable vertex buffers shared by every chunk mesher.
 *
 * Meshers used to allocate a worst-case buffer set per call (16*16*64*24 verts
 * ≈ 26 MB). Since a mesh is rebuilt on every block placement, fluid tick and
 * falling block, that allocated tens of MB per player interaction and pinned
 * ~26 MB per chunk alive (extraction returned `subarray` views, which retain
 * their parent ArrayBuffer). Buffers now start small, grow on demand, and are
 * pooled per mesher; extraction copies out exactly the bytes produced.
 *
 * @author Tomi-Tom
 */

import { BlockFace, FACE_NORMALS, FACE_LIGHT } from '../block/blockFace';
import { BlockType } from '../block/blockType';
import { getFaceTextureIndex } from '../../render/textureAtlas';

export const FACE_UVS = [
  [0, 1],
  [1, 1],
  [1, 0],
  [0, 0],
];

/** Geometry copied out of a {@link MeshBuffers}; owns its arrays. */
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

export interface MeshBuffers {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  aoArr: Float32Array;
  lightArr: Float32Array;
  animTypes: Float32Array;
  tileIndices: Float32Array;
  indices: Uint32Array;
  /** Vertices written so far. */
  vc: number;
  /** Indices written so far. */
  ic: number;
}

/**
 * Starting vertex capacity. A typical terrain chunk emits a few thousand
 * vertices, so this covers the common case without a single reallocation
 * while keeping a buffer set around 1 MB instead of 26 MB.
 */
const INITIAL_VERT_CAPACITY = 16384;

/** Indices per vertex: quads emit 6 indices per 4 vertices, so 1.5 rounded up. */
const INDICES_PER_VERT = 2;

export function createMeshBuffers(vertCapacity = INITIAL_VERT_CAPACITY): MeshBuffers {
  return {
    positions: new Float32Array(vertCapacity * 3),
    normals: new Float32Array(vertCapacity * 3),
    uvs: new Float32Array(vertCapacity * 2),
    colors: new Float32Array(vertCapacity * 3),
    aoArr: new Float32Array(vertCapacity),
    lightArr: new Float32Array(vertCapacity),
    animTypes: new Float32Array(vertCapacity),
    tileIndices: new Float32Array(vertCapacity),
    indices: new Uint32Array(vertCapacity * INDICES_PER_VERT),
    vc: 0,
    ic: 0,
  };
}

/** Rewind a buffer set for reuse. Keeps the allocated capacity. */
export function resetMeshBuffers(buf: MeshBuffers): void {
  buf.vc = 0;
  buf.ic = 0;
}

function grownF32(src: Float32Array, length: number): Float32Array {
  const out = new Float32Array(length);
  out.set(src);
  return out;
}

/** Current vertex capacity of a buffer set. */
export function vertCapacity(buf: MeshBuffers): number {
  return buf.aoArr.length;
}

/**
 * Guarantee room for `extraVerts` more vertices (and their indices), growing
 * by doubling. Called from the emit helpers so no mesher can forget it.
 */
export function ensureVertCapacity(buf: MeshBuffers, extraVerts: number): void {
  const needed = buf.vc + extraVerts;
  const capacity = vertCapacity(buf);
  if (needed <= capacity) return;

  let next = capacity || INITIAL_VERT_CAPACITY;
  while (next < needed) next *= 2;

  buf.positions = grownF32(buf.positions, next * 3);
  buf.normals = grownF32(buf.normals, next * 3);
  buf.uvs = grownF32(buf.uvs, next * 2);
  buf.colors = grownF32(buf.colors, next * 3);
  buf.aoArr = grownF32(buf.aoArr, next);
  buf.lightArr = grownF32(buf.lightArr, next);
  buf.animTypes = grownF32(buf.animTypes, next);
  buf.tileIndices = grownF32(buf.tileIndices, next);
  const indices = new Uint32Array(next * INDICES_PER_VERT);
  indices.set(buf.indices);
  buf.indices = indices;
}

/**
 * Copy the written range out of a buffer set.
 *
 * Copies rather than `subarray` views on purpose: a view keeps the whole
 * (poolable, reusable) parent buffer alive and would be overwritten by the
 * next mesh built with the same buffers.
 */
export function extractGeometry(buf: MeshBuffers): RawGeometry {
  const { vc, ic } = buf;
  return {
    positions: buf.positions.slice(0, vc * 3),
    normals: buf.normals.slice(0, vc * 3),
    uvs: buf.uvs.slice(0, vc * 2),
    colors: buf.colors.slice(0, vc * 3),
    indices: buf.indices.slice(0, ic),
    ao: buf.aoArr.slice(0, vc),
    light: buf.lightArr.slice(0, vc),
    animTypes: buf.animTypes.slice(0, vc),
    tileIndices: buf.tileIndices.slice(0, vc),
    vertCount: vc,
    indexCount: ic,
  };
}

/**
 * Lazily-created scratch buffer sets, keyed by call site.
 *
 * Meshing is synchronous and non-reentrant (main thread or inside a worker),
 * so a given key can safely hand back the same buffers on every call. Each
 * mesher uses its own key so nested calls — `greedyMeshSplit` filling opaque
 * and water while `buildCrossSprites` runs after — never share a set.
 */
const scratchPool = new Map<string, MeshBuffers>();

/** Borrow the reset scratch buffer set registered under `key`. */
export function acquireMeshBuffers(key: string): MeshBuffers {
  let buf = scratchPool.get(key);
  if (buf === undefined) {
    buf = createMeshBuffers();
    scratchPool.set(key, buf);
  } else {
    resetMeshBuffers(buf);
  }
  return buf;
}

/**
 * Drop every pooled buffer set.
 *
 * Exposed for tests; the pool is deliberately kept across sessions, the
 * buffers are reusable.
 */
export function clearMeshBufferPool(): void {
  scratchPool.clear();
}

export function emitFaceVerts(
  buf: MeshBuffers,
  x: number,
  y: number,
  z: number,
  face: BlockFace,
  ao: number[],
  verts: number[][],
  blockLight = 0,
  animType = 0,
): void {
  ensureVertCapacity(buf, 4);
  const n = FACE_NORMALS[face],
    light = FACE_LIGHT[face],
    nl = blockLight / 15;
  const { vc } = buf;
  for (let i = 0; i < 4; i++) {
    const vi = vc + i,
      v = verts[i];
    buf.positions[vi * 3] = x + v[0];
    buf.positions[vi * 3 + 1] = y + v[1];
    buf.positions[vi * 3 + 2] = z + v[2];
    buf.normals[vi * 3] = n[0];
    buf.normals[vi * 3 + 1] = n[1];
    buf.normals[vi * 3 + 2] = n[2];
    buf.uvs[vi * 2] = FACE_UVS[i][0];
    buf.uvs[vi * 2 + 1] = FACE_UVS[i][1];
    buf.colors[vi * 3] = light;
    buf.colors[vi * 3 + 1] = light;
    buf.colors[vi * 3 + 2] = light;
    buf.aoArr[vi] = ao[i];
    buf.lightArr[vi] = nl;
    buf.animTypes[vi] = animType;
  }
}

export function emitFaceIndices(
  buf: MeshBuffers,
  ao: number[],
  block: BlockType,
  face: BlockFace,
): void {
  // No-op on the paths whose vertex helper already grew the buffers, but it is
  // this function that advances vc/ic, so it must never write past capacity.
  ensureVertCapacity(buf, 4);
  const tile = getFaceTextureIndex(block, face);
  const { vc, ic } = buf;
  for (let i = 0; i < 4; i++) buf.tileIndices[vc + i] = tile;
  const flip = ao[0] + ao[2] > ao[1] + ao[3];
  if (flip) {
    buf.indices[ic] = vc + 1;
    buf.indices[ic + 1] = vc + 2;
    buf.indices[ic + 2] = vc;
    buf.indices[ic + 3] = vc + 2;
    buf.indices[ic + 4] = vc + 3;
    buf.indices[ic + 5] = vc;
  } else {
    buf.indices[ic] = vc;
    buf.indices[ic + 1] = vc + 1;
    buf.indices[ic + 2] = vc + 2;
    buf.indices[ic + 3] = vc;
    buf.indices[ic + 4] = vc + 2;
    buf.indices[ic + 5] = vc + 3;
  }
  buf.vc = vc + 4;
  buf.ic = ic + 6;
}
