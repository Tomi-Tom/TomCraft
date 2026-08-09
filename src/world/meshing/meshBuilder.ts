/**
 * @file meshBuilder.ts
 * @description Merges opaque, cross-sprite and water geometry into transferable chunk mesh data
 * @author Tomi-Tom
 */

import { Chunk } from '../chunk/chunk';
import { greedyMeshSplit, type RawGeometry, type NeighborChunks } from './greedyMesher';
import { buildCrossSprites } from './crossMesher';

export interface MeshData {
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

export interface SplitMeshData {
  opaque: MeshData;
  water: MeshData;
}

function mergeTypedArray(A: Float32Array, B: Float32Array, offsetB: number): Float32Array {
  const out = new Float32Array(A.length + B.length);
  out.set(A);
  out.set(B, offsetB);
  return out;
}

function mergeGeometry(a: RawGeometry, b: RawGeometry): MeshData {
  const vertCount = a.vertCount + b.vertCount,
    indexCount = a.indexCount + b.indexCount;
  const vc3 = a.vertCount * 3,
    vc2 = a.vertCount * 2,
    vc1 = a.vertCount;
  const positions = mergeTypedArray(a.positions, b.positions, vc3);
  const normals = mergeTypedArray(a.normals, b.normals, vc3);
  const uvs = mergeTypedArray(a.uvs, b.uvs, vc2);
  const colors = mergeTypedArray(a.colors, b.colors, vc3);
  const ao = mergeTypedArray(a.ao, b.ao, vc1);
  const light = mergeTypedArray(a.light, b.light, vc1);
  const animTypes = mergeTypedArray(a.animTypes, b.animTypes, vc1);
  const tileIndices = mergeTypedArray(a.tileIndices, b.tileIndices, vc1);
  const indices = new Uint32Array(indexCount);
  indices.set(a.indices);
  for (let i = 0; i < b.indexCount; i++) indices[a.indexCount + i] = b.indices[i] + a.vertCount;
  return {
    positions,
    normals,
    uvs,
    colors,
    indices,
    ao,
    light,
    animTypes,
    tileIndices,
    vertCount,
    indexCount,
  };
}

/**
 * `RawGeometry` already owns tightly-sized arrays copied out of the shared
 * mesh buffers, so the fields can be adopted directly.
 */
function rawToMeshData(raw: RawGeometry): MeshData {
  return {
    positions: raw.positions,
    normals: raw.normals,
    uvs: raw.uvs,
    colors: raw.colors,
    indices: raw.indices,
    ao: raw.ao,
    light: raw.light,
    animTypes: raw.animTypes,
    tileIndices: raw.tileIndices,
    vertCount: raw.vertCount,
    indexCount: raw.indexCount,
  };
}

export function buildChunkMesh(chunk: Chunk, neighbors?: NeighborChunks): SplitMeshData {
  const { opaque, water } = greedyMeshSplit(chunk, neighbors);
  const cross = buildCrossSprites(chunk);
  return {
    opaque: mergeGeometry(opaque, cross),
    water: rawToMeshData(water),
  };
}
