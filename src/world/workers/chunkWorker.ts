/**
 * @file chunkWorker.ts
 * @description Web Worker chunk pipeline: generate, light, mesh and post back transferable buffers
 * @author Tomi-Tom
 */

import { Chunk } from '../chunk/chunk';
import { generateTerrain } from '../generation/terrainGenerator';
import { buildChunkMesh, type SplitMeshData, type MeshData } from '../meshing/meshBuilder';
import { markGenerated, collectPatches, type PendingBlock } from '../generation/pendingDecorations';
import type {
  ChestPlacement,
  SpawnerPlacement,
  VillagerSpawn,
} from '../generation/structureGenerator';
import { propagateLight } from '../lighting/lightMap';
import { DimensionId, getDimension, dimensionSeed } from '../dimension/dimensionId';
import { registerOverworldDimension } from '../dimension/overworldDimension';
import { registerNetherDimension } from '../generation/nether/netherTerrainGenerator';
import { registerEndDimension } from '../generation/end/endTerrainGenerator';

// Ensure every dimension generator is available in the worker thread before
// any chunk request is processed. The main thread dispatches by DimensionId;
// the worker resolves the generator from the same registry.
registerOverworldDimension();
registerNetherDimension();
registerEndDimension();

export interface ChunkWorkerRequest {
  cx: number;
  cz: number;
  seed: number;
  /** Dimension to generate. Defaults to Overworld for backward compat. */
  dimension?: DimensionId;
}

export interface ChunkPatch {
  cx: number;
  cz: number;
  blocks: PendingBlock[];
}

export interface ChunkWorkerResponse {
  cx: number;
  cz: number;
  dimension?: DimensionId;
  blocks: ArrayBuffer;
  light: ArrayBuffer;
  meta: ArrayBuffer;
  mesh: SplitMeshData;
  patches: ChunkPatch[];
  chests: ChestPlacement[];
  spawners: SpawnerPlacement[];
  villagerSpawns: VillagerSpawn[];
}

/** Process a chunk generation request and return the result. */
export function processChunk(req: ChunkWorkerRequest): ChunkWorkerResponse {
  const chunk = new Chunk(req.cx, req.cz);
  const dimension = req.dimension ?? DimensionId.OVERWORLD;
  const dimSeed = dimensionSeed(req.seed, dimension);
  const result =
    dimension === DimensionId.OVERWORLD
      ? generateTerrain(chunk, req.seed)
      : getDimension(dimension).generateTerrain(chunk, dimSeed);
  markGenerated(req.cx, req.cz);
  const patches = collectPatches();
  propagateLight(chunk);
  const mesh = buildChunkMesh(chunk);
  // Use raw buffers directly — chunk is not reused after postMessage transfer
  const blocks = chunk.blocks.buffer as ArrayBuffer;
  const light = chunk.light.buffer as ArrayBuffer;
  const meta = chunk.meta.buffer as ArrayBuffer;
  return {
    cx: req.cx,
    cz: req.cz,
    dimension,
    blocks,
    light,
    meta,
    mesh,
    patches,
    chests: result.chests,
    spawners: result.spawners,
    villagerSpawns: result.villagerSpawns,
  };
}

function meshDataTransferables(md: MeshData): ArrayBuffer[] {
  return [
    md.positions.buffer as ArrayBuffer,
    md.normals.buffer as ArrayBuffer,
    md.uvs.buffer as ArrayBuffer,
    md.colors.buffer as ArrayBuffer,
    md.indices.buffer as ArrayBuffer,
    md.ao.buffer as ArrayBuffer,
    md.light.buffer as ArrayBuffer,
    md.animTypes.buffer as ArrayBuffer,
    md.tileIndices.buffer as ArrayBuffer,
  ];
}

/** Collect transferable ArrayBuffers from a response for postMessage. */
export function getTransferables(resp: ChunkWorkerResponse): ArrayBuffer[] {
  return [
    resp.blocks,
    resp.light,
    resp.meta,
    ...meshDataTransferables(resp.mesh.opaque),
    ...meshDataTransferables(resp.mesh.water),
  ];
}

// Worker entry point — only active when running as a Web Worker
if (
  typeof self !== 'undefined' &&
  typeof (self as unknown as Record<string, unknown>).document === 'undefined'
) {
  self.onmessage = (e: MessageEvent<ChunkWorkerRequest>) => {
    const resp = processChunk(e.data);
    const transfers = getTransferables(resp);
    (self as unknown as Worker).postMessage(resp, transfers);
  };
}
