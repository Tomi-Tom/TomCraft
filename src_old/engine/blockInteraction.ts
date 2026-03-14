import { BlockType } from './chunk';
import type { World } from './world';
import type { RaycastHit } from '../render/renderer';

// ─── Hardness table ────────────────────────────────────────────────────────────
// Inspired by Minecraft Java Edition hardness values.
// Hand break time = hardness × BASE_MULT seconds.
// With correct tool: ÷ toolMult (wood=2, stone=4).

const BASE_MULT = 2.5; // hand multiplier

const HARDNESS: Partial<Record<BlockType, number>> = {
  // ── Instant ────────────────────────────────────────────────────────────────
  [BlockType.WATER]:          0,
  [BlockType.TALL_GRASS]:     0,
  [BlockType.ROSE]:           0,
  [BlockType.DANDELION]:      0,
  [BlockType.FERN]:           0,
  [BlockType.POPPY]:          0,

  // ── Soft (earthy / organic) ────────────────────────────────────────────────
  [BlockType.LEAVES]:         0.20,  // 0.5s hand
  [BlockType.BIRCH_LEAVES]:   0.20,
  [BlockType.SPRUCE_LEAVES]:  0.20,
  [BlockType.GLASS]:          0.30,  // 0.75s hand
  [BlockType.GRASS]:          0.50,  // 1.25s hand
  [BlockType.DIRT]:           0.50,
  [BlockType.PODZOL]:         0.50,
  [BlockType.SNOW_GRASS]:     0.50,
  [BlockType.SAND]:           0.50,
  [BlockType.RED_SAND]:       0.50,
  [BlockType.GRAVEL]:         0.60,  // 1.5s hand
  [BlockType.CACTUS]:         0.40,  // 1.0s hand

  // ── Wood ──────────────────────────────────────────────────────────────────
  [BlockType.WOOD]:           2.00,  // 5.0s hand, 2.5s wood axe, 1.25s stone axe
  [BlockType.BIRCH_WOOD]:     2.00,
  [BlockType.SPRUCE_WOOD]:    2.00,
  [BlockType.OAK_PLANKS]:     2.00,
  [BlockType.CRAFTING_TABLE]: 2.50,

  // ── Stone / mineral ────────────────────────────────────────────────────────
  [BlockType.SANDSTONE]:      0.80,  // 2.0s hand, 0.5s wood pick, 0.25s stone pick
  [BlockType.STONE]:          1.50,  // 3.75s hand, 1.9s wood pick, 0.95s stone pick
  [BlockType.STONE_BRICKS]:   1.50,
  [BlockType.COBBLESTONE]:    2.00,  // 5.0s hand, 2.5s wood pick, 1.25s stone pick
  [BlockType.COAL_ORE]:       3.00,  // 7.5s hand, 3.75s wood pick, 1.9s stone pick
  [BlockType.IRON_ORE]:       3.00,  // needs stone pick to drop

  // ── New ores ───────────────────────────────────────────────────────────────
  [BlockType.GOLD_ORE]:       3.00,
  [BlockType.DIAMOND_ORE]:    3.00,

  // ── Unbreakable ────────────────────────────────────────────────────────────
  [BlockType.BEDROCK]:        Infinity,
};

// ─── Tool types ────────────────────────────────────────────────────────────────

type ToolType = 'pickaxe' | 'axe' | 'sword' | 'shovel';
type ToolTier = 0 | 1 | 2 | 3 | 4 | 5; // 0=hand, 1=wooden, 2=stone, 3=iron, 4=gold, 5=diamond

interface ToolInfo { type: ToolType; tier: ToolTier; mult: number; }

const TOOL_INFO: Partial<Record<BlockType, ToolInfo>> = {
  // ── Wooden ────────────────────────────────────────────────────────────────
  [BlockType.WOODEN_PICKAXE]: { type: 'pickaxe', tier: 1, mult: 2 },
  [BlockType.WOODEN_AXE]:     { type: 'axe',     tier: 1, mult: 2 },
  [BlockType.WOODEN_SWORD]:   { type: 'sword',   tier: 1, mult: 1.5 },
  [BlockType.WOODEN_SHOVEL]:  { type: 'shovel',  tier: 1, mult: 2 },
  // ── Stone ─────────────────────────────────────────────────────────────────
  [BlockType.STONE_PICKAXE]:  { type: 'pickaxe', tier: 2, mult: 4 },
  [BlockType.STONE_AXE]:      { type: 'axe',     tier: 2, mult: 4 },
  [BlockType.STONE_SWORD]:    { type: 'sword',   tier: 2, mult: 2 },
  [BlockType.STONE_SHOVEL]:   { type: 'shovel',  tier: 2, mult: 4 },
  // ── Iron ──────────────────────────────────────────────────────────────────
  [BlockType.IRON_PICKAXE]:   { type: 'pickaxe', tier: 3, mult: 6 },
  [BlockType.IRON_AXE]:       { type: 'axe',     tier: 3, mult: 6 },
  [BlockType.IRON_SWORD]:     { type: 'sword',   tier: 3, mult: 3 },
  [BlockType.IRON_SHOVEL]:    { type: 'shovel',  tier: 3, mult: 6 },
  // ── Gold ──────────────────────────────────────────────────────────────────
  [BlockType.GOLD_PICKAXE]:   { type: 'pickaxe', tier: 4, mult: 12 },
  [BlockType.GOLD_AXE]:       { type: 'axe',     tier: 4, mult: 12 },
  [BlockType.GOLD_SWORD]:     { type: 'sword',   tier: 4, mult: 3 },
  [BlockType.GOLD_SHOVEL]:    { type: 'shovel',  tier: 4, mult: 12 },
  // ── Diamond ───────────────────────────────────────────────────────────────
  [BlockType.DIAMOND_PICKAXE]: { type: 'pickaxe', tier: 5, mult: 8 },
  [BlockType.DIAMOND_AXE]:     { type: 'axe',     tier: 5, mult: 8 },
  [BlockType.DIAMOND_SWORD]:   { type: 'sword',   tier: 5, mult: 4 },
  [BlockType.DIAMOND_SHOVEL]:  { type: 'shovel',  tier: 5, mult: 8 },
};

// ─── Block tool affinity ───────────────────────────────────────────────────────
// Which tool type gives a speed bonus on this block.

const BEST_TOOL: Partial<Record<BlockType, ToolType>> = {
  // Pickaxes
  [BlockType.STONE]:          'pickaxe',
  [BlockType.COBBLESTONE]:    'pickaxe',
  [BlockType.SANDSTONE]:      'pickaxe',
  [BlockType.STONE_BRICKS]:   'pickaxe',
  [BlockType.COAL_ORE]:       'pickaxe',
  [BlockType.IRON_ORE]:       'pickaxe',
  [BlockType.GOLD_ORE]:       'pickaxe',
  [BlockType.DIAMOND_ORE]:    'pickaxe',
  // Axes
  [BlockType.WOOD]:           'axe',
  [BlockType.BIRCH_WOOD]:     'axe',
  [BlockType.SPRUCE_WOOD]:    'axe',
  [BlockType.OAK_PLANKS]:     'axe',
  [BlockType.CRAFTING_TABLE]: 'axe',
  // Swords
  [BlockType.LEAVES]:         'sword',
  [BlockType.BIRCH_LEAVES]:   'sword',
  [BlockType.SPRUCE_LEAVES]:  'sword',
  [BlockType.CACTUS]:         'sword',
  // Shovels
  [BlockType.GRASS]:          'shovel',
  [BlockType.DIRT]:           'shovel',
  [BlockType.PODZOL]:         'shovel',
  [BlockType.SNOW_GRASS]:     'shovel',
  [BlockType.SAND]:           'shovel',
  [BlockType.RED_SAND]:       'shovel',
  [BlockType.GRAVEL]:         'shovel',
};

// ─── Minimum tool tier to obtain a drop ───────────────────────────────────────
// Breaking without meeting the minimum tier destroys the block but drops nothing.
//   0 = any tool or hand
//   1 = any pickaxe / axe
//   2 = stone pickaxe or better

const MIN_TIER: Partial<Record<BlockType, ToolTier>> = {
  [BlockType.STONE]:          1,  // needs any pickaxe to drop
  [BlockType.COBBLESTONE]:    1,
  [BlockType.SANDSTONE]:      1,
  [BlockType.STONE_BRICKS]:   1,
  [BlockType.COAL_ORE]:       1,
  [BlockType.IRON_ORE]:       2,  // needs stone pickaxe minimum
  [BlockType.GOLD_ORE]:       3,  // needs iron pickaxe minimum
  [BlockType.DIAMOND_ORE]:    3,
};

// ─── Ore → material drop table ────────────────────────────────────────────────
// Ores that smelt into a different item when mined.

export const DROP_TABLE: Partial<Record<BlockType, BlockType>> = {
  [BlockType.IRON_ORE]:    BlockType.IRON_INGOT,
  [BlockType.GOLD_ORE]:    BlockType.GOLD_INGOT,
  [BlockType.DIAMOND_ORE]: BlockType.DIAMOND,
};

// ─── Public helpers ────────────────────────────────────────────────────────────

/** Effective break time in seconds for a block with the held item. */
export function effectiveBreakTime(blockType: BlockType, heldItem: BlockType): number {
  const hardness = HARDNESS[blockType] ?? 1.0;
  if (hardness === 0)        return 0;
  if (hardness === Infinity)  return Infinity;

  const base     = hardness * BASE_MULT;
  const tool     = TOOL_INFO[heldItem];
  const bestTool = BEST_TOOL[blockType];

  // Tool gives a speed bonus only when the tool type matches the block's affinity
  if (tool && bestTool && tool.type === bestTool) {
    return base / tool.mult;
  }
  return base; // hand speed — wrong tool or no tool
}

/**
 * Returns true if the held item meets the block's minimum tool requirement.
 * If false, the block will break but yield no item drop.
 */
export function canDrop(blockType: BlockType, heldItem: BlockType): boolean {
  const minTier = MIN_TIER[blockType] ?? 0;
  if (minTier === 0) return true;

  const tool     = TOOL_INFO[heldItem];
  const bestTool = BEST_TOOL[blockType];

  // Must have a tool of the correct type AND matching tier
  if (!tool || !bestTool || tool.type !== bestTool) return false;
  return tool.tier >= minTier;
}

// ─── BlockInteraction ─────────────────────────────────────────────────────────

export class BlockInteraction {
  private lmbHeld       = false;
  private breakTarget:  RaycastHit | null = null;
  private breakProgress = 0;

  constructor(private readonly fillEl: HTMLElement) {}

  get isBreaking(): boolean           { return this.lmbHeld && this.breakTarget !== null; }
  get progress():   number            { return this.breakProgress; }
  get target():     RaycastHit | null { return this.breakTarget; }

  startBreak(): void { this.lmbHeld = true; }

  stopBreak(): void {
    this.lmbHeld = false;
    this.reset();
  }

  reset(): void {
    this.breakTarget   = null;
    this.breakProgress = 0;
    this.fillEl.style.width = '0%';
  }

  update(
    dt:       number,
    hit:      RaycastHit | null,
    world:    World,
    heldItem: BlockType,
    onBreak:  (x: number, y: number, z: number) => void,
  ): void {
    if (!this.lmbHeld || !hit) {
      this.breakTarget   = null;
      this.breakProgress = 0;
      this.fillEl.style.width = '0%';
      return;
    }

    const same = this.breakTarget !== null &&
      hit.x === this.breakTarget.x &&
      hit.y === this.breakTarget.y &&
      hit.z === this.breakTarget.z;

    if (!same) { this.breakTarget = hit; this.breakProgress = 0; }

    const btime = effectiveBreakTime(world.getBlock(hit.x, hit.y, hit.z), heldItem);
    if (btime === Infinity) return;

    if (btime === 0) {
      onBreak(hit.x, hit.y, hit.z);
      this.reset();
      return;
    }

    this.breakProgress = Math.min(1, this.breakProgress + dt / btime);
    this.fillEl.style.width = `${Math.round(this.breakProgress * 100)}%`;

    if (this.breakProgress >= 1) {
      onBreak(hit.x, hit.y, hit.z);
      this.reset();
    }
  }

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
