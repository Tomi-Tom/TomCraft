import * as THREE from 'three';

// ─── Dimensions ───────────────────────────────────────────────────────────────
export const CHUNK_WIDTH  = 16;
export const CHUNK_DEPTH  = 16;
export const CHUNK_HEIGHT = 64;
export const CHUNK_VOLUME = CHUNK_WIDTH * CHUNK_DEPTH * CHUNK_HEIGHT; // 16 384

// ─── Block types ──────────────────────────────────────────────────────────────
// Regular enum — const enum is not safe across Vite/esbuild module boundaries.
export enum BlockType {
  AIR          = 0,
  GRASS        = 1,
  DIRT         = 2,
  STONE        = 3,
  SAND         = 4,
  WATER        = 5,
  WOOD         = 6,   // oak
  LEAVES       = 7,   // oak leaves
  BEDROCK      = 8,
  COBBLESTONE  = 9,
  GRAVEL       = 10,
  COAL_ORE     = 11,
  IRON_ORE     = 12,
  SNOW_GRASS   = 13,
  // Trees
  BIRCH_WOOD   = 14,
  BIRCH_LEAVES = 15,
  SPRUCE_WOOD  = 16,
  SPRUCE_LEAVES= 17,
  // Biome ground
  PODZOL       = 18,
  CACTUS       = 19,
  RED_SAND     = 20,
  // Decorative cross sprites
  TALL_GRASS   = 21,
  ROSE         = 22,
  DANDELION    = 23,
  FERN         = 24,
  POPPY        = 25,
  // Craftable blocks
  OAK_PLANKS     = 26,
  GLASS          = 27,
  SANDSTONE      = 28,
  STONE_BRICKS   = 29,
  CRAFTING_TABLE = 30,
  // Items (inventory-only, never placed in the world)
  STICK          = 31,
  WOODEN_PICKAXE = 32,
  WOODEN_AXE     = 33,
  WOODEN_SWORD   = 34,
  STONE_PICKAXE  = 35,
  STONE_AXE      = 36,
  STONE_SWORD    = 37,
  // New ores (also rendered in the world — atlas slots 38 & 39)
  GOLD_ORE       = 38,
  DIAMOND_ORE    = 39,
  // Smelted materials (inventory-only)
  IRON_INGOT     = 40,
  GOLD_INGOT     = 41,
  DIAMOND        = 42,
  // Shovel tools
  WOODEN_SHOVEL  = 43,
  STONE_SHOVEL   = 44,
  // Iron tools
  IRON_PICKAXE   = 45,
  IRON_AXE       = 46,
  IRON_SWORD     = 47,
  IRON_SHOVEL    = 48,
  // Gold tools
  GOLD_PICKAXE   = 49,
  GOLD_AXE       = 50,
  GOLD_SWORD     = 51,
  GOLD_SHOVEL    = 52,
  // Diamond tools
  DIAMOND_PICKAXE = 53,
  DIAMOND_AXE    = 54,
  DIAMOND_SWORD  = 55,
  DIAMOND_SHOVEL = 56,
}

// ─── Block property tables ────────────────────────────────────────────────────
// Flat Uint8Array lookups — one array access instead of a switch per voxel.

/** 1 = the block is solid (collidable, occludes faces). */
export const BLOCK_SOLID = new Uint8Array(256);
BLOCK_SOLID[BlockType.GRASS]        = 1;
BLOCK_SOLID[BlockType.DIRT]         = 1;
BLOCK_SOLID[BlockType.STONE]        = 1;
BLOCK_SOLID[BlockType.SAND]         = 1;
BLOCK_SOLID[BlockType.WOOD]         = 1;
BLOCK_SOLID[BlockType.LEAVES]       = 1;
BLOCK_SOLID[BlockType.BEDROCK]      = 1;
BLOCK_SOLID[BlockType.COBBLESTONE]  = 1;
BLOCK_SOLID[BlockType.GRAVEL]       = 1;
BLOCK_SOLID[BlockType.COAL_ORE]     = 1;
BLOCK_SOLID[BlockType.IRON_ORE]     = 1;
BLOCK_SOLID[BlockType.SNOW_GRASS]   = 1;
BLOCK_SOLID[BlockType.BIRCH_WOOD]   = 1;
BLOCK_SOLID[BlockType.BIRCH_LEAVES] = 1;
BLOCK_SOLID[BlockType.SPRUCE_WOOD]  = 1;
BLOCK_SOLID[BlockType.SPRUCE_LEAVES]= 1;
BLOCK_SOLID[BlockType.PODZOL]       = 1;
BLOCK_SOLID[BlockType.CACTUS]       = 1;
BLOCK_SOLID[BlockType.RED_SAND]     = 1;
BLOCK_SOLID[BlockType.OAK_PLANKS]   = 1;
BLOCK_SOLID[BlockType.GLASS]        = 1;
BLOCK_SOLID[BlockType.SANDSTONE]    = 1;
BLOCK_SOLID[BlockType.STONE_BRICKS]   = 1;
BLOCK_SOLID[BlockType.CRAFTING_TABLE] = 1;
BLOCK_SOLID[BlockType.GOLD_ORE]       = 1;
BLOCK_SOLID[BlockType.DIAMOND_ORE]    = 1;
// Items are NOT solid
// Cross sprites are NOT solid (walkable-through)

/** 1 = the block is a cross sprite (rendered as two diagonal quads, not a cube). */
export const BLOCK_CROSS = new Uint8Array(256);
BLOCK_CROSS[BlockType.TALL_GRASS] = 1;
BLOCK_CROSS[BlockType.ROSE]       = 1;
BLOCK_CROSS[BlockType.DANDELION]  = 1;
BLOCK_CROSS[BlockType.FERN]       = 1;
BLOCK_CROSS[BlockType.POPPY]      = 1;

/** 1 = the block is transparent (don't cull the face behind it). */
export const BLOCK_TRANSPARENT = new Uint8Array(256);
BLOCK_TRANSPARENT[BlockType.AIR]           = 1;
BLOCK_TRANSPARENT[BlockType.WATER]         = 1;
BLOCK_TRANSPARENT[BlockType.LEAVES]        = 1;
BLOCK_TRANSPARENT[BlockType.BIRCH_LEAVES]  = 1;
BLOCK_TRANSPARENT[BlockType.SPRUCE_LEAVES] = 1;
BLOCK_TRANSPARENT[BlockType.GLASS]         = 1;
// Cross sprites are transparent so adjacent cube faces stay visible.
BLOCK_TRANSPARENT[BlockType.TALL_GRASS] = 1;
BLOCK_TRANSPARENT[BlockType.ROSE]       = 1;
BLOCK_TRANSPARENT[BlockType.DANDELION]  = 1;
BLOCK_TRANSPARENT[BlockType.FERN]       = 1;
BLOCK_TRANSPARENT[BlockType.POPPY]      = 1;

// ─── Wire-transfer type (Worker → main thread) ────────────────────────────────

/**
 * Plain object returned by the chunk worker via postMessage + transfer.
 * The voxel buffer is transferred (zero-copy), not cloned.
 */
export interface ChunkTransfer {
  cx: number;
  cz: number;
  buffer: ArrayBuffer; // Uint8Array.buffer of CHUNK_VOLUME bytes
}

// ─── Chunk ────────────────────────────────────────────────────────────────────

/**
 * Chunk owns a 16 × 16 × 64 voxel grid as a flat Uint8Array.
 *
 * Index layout (x-major → z → y):
 *   i = x + z * CHUNK_WIDTH + y * (CHUNK_WIDTH * CHUNK_DEPTH)
 *
 * This makes horizontal XZ slices contiguous in memory, which is the hot
 * access pattern for the greedy mesher scanning Y layers.
 *
 * Chunk objects live ONLY on the main thread.  The worker creates a raw
 * ChunkTransfer and the World reconstructs a Chunk from it.
 */
export class Chunk {
  readonly cx: number;
  readonly cz: number;
  readonly voxels: Uint8Array;

  /** Renderer sets this flag whenever geometry needs to be rebuilt. */
  isDirty = true;

  /**
   * World-space AABB for frustum culling.
   * Computed once from cx/cz; never changes.
   */
  readonly boundingBox: THREE.Box3;

  /** Set by the renderer — the live Three.js mesh for this chunk. */
  mesh: THREE.Mesh | null = null;

  constructor(cx: number, cz: number, voxels?: Uint8Array) {
    this.cx = cx;
    this.cz = cz;
    this.voxels = voxels ?? new Uint8Array(CHUNK_VOLUME);

    const wx = cx * CHUNK_WIDTH;
    const wz = cz * CHUNK_DEPTH;
    this.boundingBox = new THREE.Box3(
      new THREE.Vector3(wx,             0,            wz),
      new THREE.Vector3(wx + CHUNK_WIDTH, CHUNK_HEIGHT, wz + CHUNK_DEPTH),
    );
  }

  /** Reconstruct a Chunk from the zero-copy transfer sent by the worker. */
  static fromTransfer(t: ChunkTransfer): Chunk {
    return new Chunk(t.cx, t.cz, new Uint8Array(t.buffer));
  }

  // ── Indexing ───────────────────────────────────────────────────────────────

  static index(x: number, y: number, z: number): number {
    return x + z * CHUNK_WIDTH + y * (CHUNK_WIDTH * CHUNK_DEPTH);
  }

  /** Unsigned right-shift handles negatives: (-1 >>> 0) > CHUNK_WIDTH. */
  static inBounds(x: number, y: number, z: number): boolean {
    return (x >>> 0) < CHUNK_WIDTH &&
           (y >>> 0) < CHUNK_HEIGHT &&
           (z >>> 0) < CHUNK_DEPTH;
  }

  // ── Accessors ──────────────────────────────────────────────────────────────

  getBlock(x: number, y: number, z: number): BlockType {
    if (!Chunk.inBounds(x, y, z)) return BlockType.AIR;
    return this.voxels[Chunk.index(x, y, z)] as BlockType;
  }

  setBlock(x: number, y: number, z: number, type: BlockType): void {
    if (!Chunk.inBounds(x, y, z)) return;
    this.voxels[Chunk.index(x, y, z)] = type;
    this.isDirty = true;
  }

  isSolid(x: number, y: number, z: number): boolean {
    return BLOCK_SOLID[this.getBlock(x, y, z)] === 1;
  }

  isTransparent(x: number, y: number, z: number): boolean {
    return BLOCK_TRANSPARENT[this.getBlock(x, y, z)] === 1;
  }

  // ── Bulk writes (used during terrain generation) ───────────────────────────

  /** Fill an entire horizontal slice (one Y layer). */
  fillLayer(y: number, type: BlockType): void {
    if ((y >>> 0) >= CHUNK_HEIGHT) return;
    const base = y * CHUNK_WIDTH * CHUNK_DEPTH;
    this.voxels.fill(type, base, base + CHUNK_WIDTH * CHUNK_DEPTH);
    this.isDirty = true;
  }

  fill(type: BlockType): void {
    this.voxels.fill(type);
    this.isDirty = true;
  }

  // ── Coordinate helpers ─────────────────────────────────────────────────────

  /** Local voxel → world-space THREE.Vector3 (block origin). */
  localToWorld(lx: number, ly: number, lz: number): THREE.Vector3 {
    return new THREE.Vector3(
      this.cx * CHUNK_WIDTH + lx,
      ly,
      this.cz * CHUNK_DEPTH + lz,
    );
  }

  /**
   * World block position → chunk coords.
   * Floor-division works for negative coordinates too.
   */
  static worldToChunkCoords(wx: number, wz: number): [cx: number, cz: number] {
    return [Math.floor(wx / CHUNK_WIDTH), Math.floor(wz / CHUNK_DEPTH)];
  }

  /**
   * World block position → local coords inside its chunk.
   * Correctly wraps negative values.
   */
  static worldToLocal(wx: number, wy: number, wz: number): [lx: number, ly: number, lz: number] {
    const lx = ((wx % CHUNK_WIDTH)  + CHUNK_WIDTH)  % CHUNK_WIDTH;
    const lz = ((wz % CHUNK_DEPTH)  + CHUNK_DEPTH)  % CHUNK_DEPTH;
    return [lx, wy, lz];
  }

  // ── Serialisation (IndexedDB) ──────────────────────────────────────────────

  /** Returns a COPY of the voxel buffer suitable for IndexedDB storage. */
  serialize(): ArrayBuffer {
    return (this.voxels.buffer as ArrayBuffer).slice(0);
  }

  /** Create a Chunk from an ArrayBuffer loaded from IndexedDB. */
  static deserialize(cx: number, cz: number, buffer: ArrayBuffer): Chunk {
    return new Chunk(cx, cz, new Uint8Array(buffer));
  }
}
