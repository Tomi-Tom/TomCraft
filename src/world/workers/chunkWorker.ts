import { Chunk } from '../chunk/chunk';
import { generateTerrain } from '../generation/terrainGenerator';
import { buildChunkMesh, type MeshData } from '../meshing/meshBuilder';
import { markGenerated, collectPatches, type PendingBlock } from '../generation/pendingDecorations';

export interface ChunkWorkerRequest {
  cx: number;
  cz: number;
  seed: number;
}

export interface ChunkPatch {
  cx: number;
  cz: number;
  blocks: PendingBlock[];
}

export interface ChunkWorkerResponse {
  cx: number;
  cz: number;
  blocks: ArrayBuffer;
  light: ArrayBuffer;
  mesh: MeshData;
  patches: ChunkPatch[];
}

/** Process a chunk generation request and return the result. */
export function processChunk(req: ChunkWorkerRequest): ChunkWorkerResponse {
  const chunk = new Chunk(req.cx, req.cz);
  generateTerrain(chunk, req.seed);
  markGenerated(req.cx, req.cz);
  const patches = collectPatches();
  const mesh = buildChunkMesh(chunk);
  const blocks = chunk.serialize();
  const light = chunk.serializeLight();
  return { cx: req.cx, cz: req.cz, blocks, light, mesh, patches };
}

/** Collect transferable ArrayBuffers from a response for postMessage. */
export function getTransferables(resp: ChunkWorkerResponse): ArrayBuffer[] {
  return [
    resp.blocks,
    resp.light,
    resp.mesh.positions.buffer as ArrayBuffer,
    resp.mesh.normals.buffer as ArrayBuffer,
    resp.mesh.uvs.buffer as ArrayBuffer,
    resp.mesh.colors.buffer as ArrayBuffer,
    resp.mesh.indices.buffer as ArrayBuffer,
    resp.mesh.ao.buffer as ArrayBuffer,
    resp.mesh.tileIndices.buffer as ArrayBuffer,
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
