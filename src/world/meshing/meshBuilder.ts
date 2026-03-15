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
  tileIndices: Float32Array;
  vertCount: number;
  indexCount: number;
}

export interface SplitMeshData {
  opaque: MeshData;
  water: MeshData;
}

function mergeGeometry(a: RawGeometry, b: RawGeometry): MeshData {
  const vertCount = a.vertCount + b.vertCount;
  const indexCount = a.indexCount + b.indexCount;

  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const ao = new Float32Array(vertCount);
  const tileIndices = new Float32Array(vertCount);
  const indices = new Uint32Array(indexCount);

  positions.set(a.positions);
  positions.set(b.positions, a.vertCount * 3);
  normals.set(a.normals);
  normals.set(b.normals, a.vertCount * 3);
  uvs.set(a.uvs);
  uvs.set(b.uvs, a.vertCount * 2);
  colors.set(a.colors);
  colors.set(b.colors, a.vertCount * 3);
  ao.set(a.ao);
  ao.set(b.ao, a.vertCount);
  tileIndices.set(a.tileIndices);
  tileIndices.set(b.tileIndices, a.vertCount);

  indices.set(a.indices);
  for (let i = 0; i < b.indexCount; i++) {
    indices[a.indexCount + i] = b.indices[i] + a.vertCount;
  }

  return { positions, normals, uvs, colors, indices, ao, tileIndices, vertCount, indexCount };
}

function rawToMeshData(raw: RawGeometry): MeshData {
  return {
    positions: raw.positions,
    normals: raw.normals,
    uvs: raw.uvs,
    colors: raw.colors,
    indices: raw.indices,
    ao: raw.ao,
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
