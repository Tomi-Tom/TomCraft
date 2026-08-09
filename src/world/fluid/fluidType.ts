/**
 * @file fluidType.ts
 * @description Fluid definition registry with water and lava built-ins keyed by block type
 * @author Tomi-Tom
 */

import { BlockType } from '../block/blockType';

export interface FluidDef {
  /** Unique identifier string. */
  id: string;
  /** Source block type. */
  sourceBlock: BlockType;
  /** Flowing block type. */
  flowingBlock: BlockType;
  /** Maximum distance fluid spreads from source (in blocks). */
  maxDistance: number;
  /** Ticks between spread updates (higher = slower). */
  spreadDelay: number;
  /** Damage per second when entity is submerged. 0 = no damage. */
  damagePerSecond: number;
  /** Movement speed multiplier when inside fluid. 1 = normal. */
  movementModifier: number;
  /** Light level emitted (0-15). */
  lightEmission: number;
  /** Whether fluid flows downward with priority. */
  flowsDownFirst: boolean;
}

const fluidRegistry = new Map<string, FluidDef>();
const blockToFluid = new Map<BlockType, FluidDef>();

export function registerFluid(def: FluidDef): void {
  fluidRegistry.set(def.id, def);
  blockToFluid.set(def.sourceBlock, def);
  blockToFluid.set(def.flowingBlock, def);
}

export function getFluidDef(id: string): FluidDef | undefined {
  return fluidRegistry.get(id);
}

export function getFluidForBlock(block: BlockType): FluidDef | undefined {
  return blockToFluid.get(block);
}

export function isSourceBlock(block: BlockType): boolean {
  for (const def of fluidRegistry.values()) {
    if (def.sourceBlock === block) return true;
  }
  return false;
}

export function isFlowingBlock(block: BlockType): boolean {
  for (const def of fluidRegistry.values()) {
    if (def.flowingBlock === block) return true;
  }
  return false;
}

export function allFluids(): FluidDef[] {
  return Array.from(fluidRegistry.values());
}

// ── Register built-in fluids ──

registerFluid({
  id: 'water',
  sourceBlock: BlockType.WATER,
  flowingBlock: BlockType.FLOWING_WATER,
  maxDistance: 7,
  spreadDelay: 8, // ticks between updates
  damagePerSecond: 0,
  movementModifier: 0.4,
  lightEmission: 0,
  flowsDownFirst: true,
});

registerFluid({
  id: 'lava',
  sourceBlock: BlockType.LAVA,
  flowingBlock: BlockType.FLOWING_LAVA,
  maxDistance: 3,
  spreadDelay: 30, // much slower than water
  damagePerSecond: 4,
  movementModifier: 0.2,
  lightEmission: 15,
  flowsDownFirst: true,
});
