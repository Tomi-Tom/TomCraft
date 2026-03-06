import { BlockType } from './chunk';
import type { World } from './world';
import type { RaycastHit } from '../render/renderer';

// ─── Break times (seconds) per block type ─────────────────────────────────────
// 0 = instant, Infinity = unbreakable (bedrock).
const BREAK_TIMES: Partial<Record<BlockType, number>> = {
  [BlockType.GRASS]:          0.75,
  [BlockType.DIRT]:           0.75,
  [BlockType.STONE]:          1.50,
  [BlockType.SAND]:           0.75,
  [BlockType.WOOD]:           1.50,
  [BlockType.LEAVES]:         0.40,
  [BlockType.WATER]:          0,        // instant
  [BlockType.BEDROCK]:        Infinity,
  [BlockType.COBBLESTONE]:    1.50,
  [BlockType.GRAVEL]:         0.75,
  [BlockType.COAL_ORE]:       2.25,
  [BlockType.IRON_ORE]:       3.00,
  [BlockType.SNOW_GRASS]:     0.75,
  [BlockType.BIRCH_WOOD]:     1.50,
  [BlockType.BIRCH_LEAVES]:   0.40,
  [BlockType.SPRUCE_WOOD]:    1.50,
  [BlockType.SPRUCE_LEAVES]:  0.40,
  [BlockType.PODZOL]:         0.75,
  [BlockType.CACTUS]:         0.50,
  [BlockType.RED_SAND]:       0.75,
  [BlockType.OAK_PLANKS]:     1.50,
  [BlockType.GLASS]:          0.45,
  [BlockType.SANDSTONE]:      1.25,
  [BlockType.STONE_BRICKS]:   1.50,
  [BlockType.CRAFTING_TABLE]: 1.50,
};

// ─── Tool efficiency ──────────────────────────────────────────────────────────
// Each tool is effective on a set of block types; mult divides the break time.

const PICKAXE_BLOCKS = new Set<BlockType>([
  BlockType.STONE, BlockType.COBBLESTONE, BlockType.GRAVEL,
  BlockType.COAL_ORE, BlockType.IRON_ORE, BlockType.SANDSTONE,
  BlockType.STONE_BRICKS,
]);

const AXE_BLOCKS = new Set<BlockType>([
  BlockType.WOOD, BlockType.BIRCH_WOOD, BlockType.SPRUCE_WOOD,
  BlockType.OAK_PLANKS, BlockType.CRAFTING_TABLE,
]);

const SWORD_BLOCKS = new Set<BlockType>([
  BlockType.LEAVES, BlockType.BIRCH_LEAVES, BlockType.SPRUCE_LEAVES,
  BlockType.TALL_GRASS, BlockType.ROSE, BlockType.DANDELION,
  BlockType.FERN, BlockType.POPPY, BlockType.CACTUS,
]);

interface ToolData { blocks: Set<BlockType>; mult: number; }

const TOOL_EFFICIENCY: Partial<Record<BlockType, ToolData>> = {
  [BlockType.WOODEN_PICKAXE]: { blocks: PICKAXE_BLOCKS, mult: 2 },
  [BlockType.STONE_PICKAXE]:  { blocks: PICKAXE_BLOCKS, mult: 4 },
  [BlockType.WOODEN_AXE]:     { blocks: AXE_BLOCKS,     mult: 2 },
  [BlockType.STONE_AXE]:      { blocks: AXE_BLOCKS,     mult: 4 },
  [BlockType.WOODEN_SWORD]:   { blocks: SWORD_BLOCKS,   mult: 1.5 },
  [BlockType.STONE_SWORD]:    { blocks: SWORD_BLOCKS,   mult: 2 },
};

function effectiveBreakTime(blockType: BlockType, heldItem: BlockType): number {
  const base = BREAK_TIMES[blockType] ?? 1.0;
  if (base === 0 || base === Infinity) return base;
  const tool = TOOL_EFFICIENCY[heldItem];
  if (!tool || !tool.blocks.has(blockType)) return base;
  return base / tool.mult;
}

// ─── BlockInteraction ─────────────────────────────────────────────────────────

/**
 * Manages player block interaction: hold-to-break (LMB) and place (RMB).
 *
 * Call `startBreak()` / `stopBreak()` on mousedown/mouseup events.
 * Call `update()` once per frame to advance break progress.
 * Call `placeBlock()` on right-click.
 */
export class BlockInteraction {
  private lmbHeld       = false;
  private breakTarget:  RaycastHit | null = null;
  private breakProgress = 0;

  constructor(private readonly fillEl: HTMLElement) {}

  // ── Accessors ───────────────────────────────────────────────────────────────

  get isBreaking(): boolean          { return this.lmbHeld && this.breakTarget !== null; }
  get progress():   number           { return this.breakProgress; }
  get target():     RaycastHit | null { return this.breakTarget; }

  // ── Mouse events ────────────────────────────────────────────────────────────

  startBreak(): void { this.lmbHeld = true; }

  stopBreak(): void {
    this.lmbHeld = false;
    this.reset();
  }

  /** Fully resets break state (e.g. on game start or pointer-lock loss). */
  reset(): void {
    this.breakTarget   = null;
    this.breakProgress = 0;
    this.fillEl.style.width = '0%';
  }

  // ── Per-frame update ────────────────────────────────────────────────────────

  /**
   * Advances break progress for the current frame.
   * `heldItem` is used to apply tool efficiency (pickaxe on stone, axe on wood, etc.).
   * Calls `onBreak(x, y, z)` the frame the block fully breaks.
   */
  update(
    dt:       number,
    hit:      RaycastHit | null,
    world:    World,
    heldItem: BlockType,
    onBreak:  (x: number, y: number, z: number) => void,
  ): void {
    // Not holding LMB or not looking at a block — clear progress.
    if (!this.lmbHeld || !hit) {
      this.breakTarget   = null;
      this.breakProgress = 0;
      this.fillEl.style.width = '0%';
      return;
    }

    // Changed target — restart from zero.
    const same = this.breakTarget !== null &&
      hit.x === this.breakTarget.x &&
      hit.y === this.breakTarget.y &&
      hit.z === this.breakTarget.z;

    if (!same) { this.breakTarget = hit; this.breakProgress = 0; }

    const btime = effectiveBreakTime(world.getBlock(hit.x, hit.y, hit.z), heldItem);
    if (btime === Infinity) return; // unbreakable — show no progress

    this.breakProgress = Math.min(1, this.breakProgress + dt / btime);
    this.fillEl.style.width = `${Math.round(this.breakProgress * 100)}%`;

    if (this.breakProgress >= 1) {
      onBreak(hit.x, hit.y, hit.z);
      this.reset();
    }
  }

  // ── Block placement ──────────────────────────────────────────────────────────

  /**
   * Places `type` on the face of `hit`, checking player overlap.
   * Returns the placed block coords or null if placement was rejected.
   */
  placeBlock(
    hit:           RaycastHit,
    type:          BlockType,
    world:         World,
    playerOverlap: (x: number, y: number, z: number) => boolean,
  ): { x: number; y: number; z: number } | null {
    if (type === BlockType.AIR) return null;

    const px = hit.x + hit.nx;
    const py = hit.y + hit.ny;
    const pz = hit.z + hit.nz;

    if (playerOverlap(px, py, pz)) return null;

    world.setBlock(px, py, pz, type);
    return { x: px, y: py, z: pz };
  }
}
