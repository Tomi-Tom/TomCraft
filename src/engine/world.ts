import { Chunk, BlockType, BLOCK_CROSS, CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from './chunk';

// ─── Config ───────────────────────────────────────────────────────────────────

/** Radius (in chunks) of the loaded area around the player. */
const LOAD_RADIUS = 4;

/**
 * Extra buffer before unloading.  Chunks within LOAD_RADIUS are kept; chunks
 * beyond LOAD_RADIUS + UNLOAD_BUFFER are removed.  The buffer prevents
 * thrashing when the player hovers on a boundary.
 */
const UNLOAD_BUFFER = 1;

// ─── Types ────────────────────────────────────────────────────────────────────

/** Callback fired when the world needs a new chunk populated with voxel data. */
export type ChunkRequestedCallback = (chunk: Chunk) => void;

/** Callback fired just before a chunk is removed from the active set. */
export type ChunkUnloadedCallback  = (chunk: Chunk) => void;

// ─── World ────────────────────────────────────────────────────────────────────

/**
 * World manages the collection of active Chunks around the player.
 *
 * Responsibilities:
 *  • Converting between world-space block coordinates and chunk coordinates.
 *  • Requesting new chunks (via callback) in distance order, closest first.
 *  • Unloading chunks that move out of range.
 *  • Providing world-space block read/write that transparently crosses chunk boundaries.
 *  • Marking adjacent chunks dirty when a border block is modified (so the
 *    mesher re-exposes the newly visible face on the neighbour).
 *
 * The World does NOT generate terrain and does NOT build meshes — those
 * responsibilities belong to the chunk worker and the renderer respectively.
 */
export class World {
  /** Deterministic seed used by terrain generation. */
  readonly seed: number;

  /** Active chunks, keyed by "cx,cz". */
  private readonly chunks = new Map<string, Chunk>();

  /**
   * Chunks that have been requested but not yet registered.
   * Prevents duplicate requests while the worker is busy.
   */
  private readonly pending = new Set<string>();

  // ── Callbacks (wire up after construction) ──────────────────────────────────

  /** Called when a fresh Chunk object needs its voxels filled. */
  onChunkRequested: ChunkRequestedCallback | null = null;

  /** Called just before a chunk is evicted from the active set. */
  onChunkUnloaded: ChunkUnloadedCallback | null = null;

  // ── Chunk coordinates of the player on the last update call ────────────────
  private lastPcx = Infinity;
  private lastPcz = Infinity;

  constructor(seed: number) {
    this.seed = seed;
  }

  // ── Coordinate utilities ───────────────────────────────────────────────────

  /** "cx,cz" map key. */
  static key(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  /** World block X/Z → chunk grid coordinates. Works for negative values. */
  static worldToChunk(wx: number, wz: number): [cx: number, cz: number] {
    return [Math.floor(wx / CHUNK_WIDTH), Math.floor(wz / CHUNK_DEPTH)];
  }

  /** World block X/Z → local coords inside the owning chunk. */
  static worldToLocal(wx: number, wz: number): [lx: number, lz: number] {
    return [
      ((wx % CHUNK_WIDTH)  + CHUNK_WIDTH)  % CHUNK_WIDTH,
      ((wz % CHUNK_DEPTH)  + CHUNK_DEPTH)  % CHUNK_DEPTH,
    ];
  }

  // ── Chunk access ───────────────────────────────────────────────────────────

  /** Returns the loaded chunk at chunk coords (cx, cz), or null. */
  getChunk(cx: number, cz: number): Chunk | null {
    return this.chunks.get(World.key(cx, cz)) ?? null;
  }

  /** Returns the chunk that contains the world-space block position. */
  getChunkAt(wx: number, wz: number): Chunk | null {
    const [cx, cz] = World.worldToChunk(wx, wz);
    return this.getChunk(cx, cz);
  }

  // ── Block read / write ─────────────────────────────────────────────────────

  /**
   * Read the block type at a world-space integer position.
   * Returns AIR for unloaded chunks or out-of-vertical-bounds positions.
   */
  getBlock(wx: number, wy: number, wz: number): BlockType {
    if ((wy >>> 0) >= CHUNK_HEIGHT) return BlockType.AIR;
    const chunk = this.getChunkAt(wx, wz);
    if (!chunk) return BlockType.AIR;
    const [lx, lz] = World.worldToLocal(wx, wz);
    return chunk.getBlock(lx, wy, lz);
  }

  /**
   * Write a block at a world-space integer position.
   * Also marks adjacent chunks dirty when the modified voxel sits on a border,
   * so their exposed faces get re-meshed.
   */
  setBlock(wx: number, wy: number, wz: number, type: BlockType): void {
    if ((wy >>> 0) >= CHUNK_HEIGHT) return;
    const [cx, cz]   = World.worldToChunk(wx, wz);
    const chunk      = this.getChunk(cx, cz);
    if (!chunk) return;

    const [lx, lz] = World.worldToLocal(wx, wz);
    chunk.setBlock(lx, wy, lz, type);

    // Dirty adjacent chunks when the modified voxel sits on a chunk border.
    if (lx === 0)               this.markDirty(cx - 1, cz);
    if (lx === CHUNK_WIDTH - 1) this.markDirty(cx + 1, cz);
    if (lz === 0)               this.markDirty(cx, cz - 1);
    if (lz === CHUNK_DEPTH - 1) this.markDirty(cx, cz + 1);
  }

  /**
   * Convenience: returns true when the block at the given world-space
   * integer coordinates is solid (for AABB collision tests).
   * Water is NOT solid — the player walks/swims through it.
   */
  isSolid(wx: number, wy: number, wz: number): boolean {
    const block = this.getBlock(Math.floor(wx), Math.floor(wy), Math.floor(wz));
    return block !== BlockType.AIR && block !== BlockType.WATER && !BLOCK_CROSS[block];
  }

  /**
   * Returns true for any non-AIR block (including WATER).
   * Used by the raycast so that water surfaces can be targeted, broken, and
   * used as a placement anchor — even though water is not physically solid.
   */
  isTargetable(wx: number, wy: number, wz: number): boolean {
    return this.getBlock(Math.floor(wx), Math.floor(wy), Math.floor(wz)) !== BlockType.AIR;
  }

  // ── Load / unload ──────────────────────────────────────────────────────────

  /**
   * Call once per frame with the player's world-space position.
   *
   * • Evicts chunks outside LOAD_RADIUS + UNLOAD_BUFFER.
   * • Requests new chunks inside LOAD_RADIUS, sorted nearest-first so the
   *   world fills in from the player outward.
   *
   * This method only enqueues requests; it does NOT block the main thread.
   * The chunk generation system (worker) must call world.registerChunk()
   * when voxel data is ready.
   */
  update(playerX: number, playerZ: number): void {
    const [pcx, pcz] = World.worldToChunk(playerX, playerZ);

    // Skip if the player hasn't moved to a new chunk since last update.
    if (pcx === this.lastPcx && pcz === this.lastPcz) return;
    this.lastPcx = pcx;
    this.lastPcz = pcz;

    this.unloadDistantChunks(pcx, pcz);
    this.requestMissingChunks(pcx, pcz);
  }

  private unloadDistantChunks(pcx: number, pcz: number): void {
    const limit = LOAD_RADIUS + UNLOAD_BUFFER;
    for (const [key, chunk] of this.chunks) {
      if (Math.abs(chunk.cx - pcx) > limit || Math.abs(chunk.cz - pcz) > limit) {
        this.onChunkUnloaded?.(chunk);
        this.chunks.delete(key);
        this.pending.delete(key);
      }
    }
  }

  private requestMissingChunks(pcx: number, pcz: number): void {
    // Collect all chunk slots in the load radius that are neither loaded nor pending.
    const toRequest: Array<[distSq: number, cx: number, cz: number]> = [];

    for (let dz = -LOAD_RADIUS; dz <= LOAD_RADIUS; dz++) {
      for (let dx = -LOAD_RADIUS; dx <= LOAD_RADIUS; dx++) {
        const cx  = pcx + dx;
        const cz  = pcz + dz;
        const key = World.key(cx, cz);
        if (!this.chunks.has(key) && !this.pending.has(key)) {
          toRequest.push([dx * dx + dz * dz, cx, cz]);
        }
      }
    }

    // Sort so the nearest chunk is requested first — gives the player visible
    // ground before distant terrain.
    toRequest.sort((a, b) => a[0] - b[0]);

    for (const [, cx, cz] of toRequest) {
      const key   = World.key(cx, cz);
      const chunk = new Chunk(cx, cz);
      this.pending.add(key);
      this.onChunkRequested?.(chunk);
    }
  }

  // ── Registration ───────────────────────────────────────────────────────────

  /**
   * Called by the chunk generation system once a chunk's voxel data is ready.
   * Moves the chunk from "pending" to "active" and marks borders dirty.
   */
  registerChunk(chunk: Chunk): void {
    const key = World.key(chunk.cx, chunk.cz);
    this.chunks.set(key, chunk);
    this.pending.delete(key);
    chunk.isDirty = true;

    // Neighbours may now have newly occluded / revealed faces.
    this.markDirty(chunk.cx - 1, chunk.cz);
    this.markDirty(chunk.cx + 1, chunk.cz);
    this.markDirty(chunk.cx,     chunk.cz - 1);
    this.markDirty(chunk.cx,     chunk.cz + 1);
  }

  // ── Iteration ──────────────────────────────────────────────────────────────

  /** Iterate over all currently active chunks (e.g. for rendering). */
  forEachChunk(cb: (chunk: Chunk) => void): void {
    for (const chunk of this.chunks.values()) cb(chunk);
  }

  /** Number of chunks currently loaded. */
  get chunkCount(): number {
    return this.chunks.size;
  }

  /** Number of chunks awaiting generation. */
  get pendingCount(): number {
    return this.pending.size;
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  private markDirty(cx: number, cz: number): void {
    const chunk = this.getChunk(cx, cz);
    if (chunk) chunk.isDirty = true;
  }
}
