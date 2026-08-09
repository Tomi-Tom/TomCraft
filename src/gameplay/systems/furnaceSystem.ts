/**
 * @file furnaceSystem.ts
 * @description Furnace tile ticking: fuel consumption, smelting progress, and output stacking
 * @author Tomi-Tom
 */

// ─── Furnace smelting system — ticks all active furnaces ─────────────────────
import { getTile, setTile, type FurnaceData } from '../../world/block/tileEntity';
import { getSmeltingRecipe, getFuelDuration } from '../crafting/smeltingRecipes';

const activeFurnaces = new Set<string>();

function toKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

function parseKey(k: string): [number, number, number] {
  const [x, y, z] = k.split(',').map(Number);
  return [x, y, z];
}

export function trackFurnace(x: number, y: number, z: number): void {
  activeFurnaces.add(toKey(x, y, z));
}

export function untrackFurnace(x: number, y: number, z: number): void {
  activeFurnaces.delete(toKey(x, y, z));
}

function tryConsumeFuel(f: FurnaceData): boolean {
  if (!f.fuel || f.fuel.count <= 0) return false;
  const dur = getFuelDuration(f.fuel.type);
  if (dur <= 0) return false;
  f.fuelTime = dur;
  f.maxFuelTime = dur;
  f.fuel.count--;
  if (f.fuel.count <= 0) f.fuel = null;
  return true;
}

function tickFurnace(f: FurnaceData, dt: number): void {
  const recipe = f.input ? getSmeltingRecipe(f.input.type) : undefined;
  if (!recipe || !f.input) {
    f.cookTime = 0;
    return;
  }
  if (f.fuelTime <= 0 && !tryConsumeFuel(f)) {
    f.cookTime = 0;
    return;
  }
  f.fuelTime = Math.max(0, f.fuelTime - dt);
  f.cookTime += dt;
  if (f.cookTime >= recipe.cookTime) {
    produceSmelted(f, recipe);
  }
}

function produceSmelted(
  f: FurnaceData,
  recipe: { output: number; count: number; cookTime: number },
): void {
  f.cookTime = 0;
  if (f.output && f.output.type !== recipe.output) return;
  if (f.output && f.output.count + recipe.count > 64) return;
  if (f.output) f.output.count += recipe.count;
  else f.output = { type: recipe.output, count: recipe.count };
  if (f.input) {
    f.input.count--;
    if (f.input.count <= 0) f.input = null;
  }
}

function shouldDeactivate(f: FurnaceData): boolean {
  return !f.input && f.fuelTime <= 0;
}

export function tickAllFurnaces(dt: number): void {
  const toRemove: string[] = [];
  for (const key of activeFurnaces) {
    const [x, y, z] = parseKey(key);
    const tile = getTile(x, y, z) as FurnaceData | undefined;
    if (!tile || tile.kind !== 'furnace') {
      toRemove.push(key);
      continue;
    }
    tickFurnace(tile, dt);
    setTile(x, y, z, tile);
    if (shouldDeactivate(tile)) toRemove.push(key);
  }
  for (const k of toRemove) activeFurnaces.delete(k);
}

export function createFurnaceSystem(): import('../../core/ecs/system').System {
  return {
    name: 'furnace',
    update(dt: number): void {
      tickAllFurnaces(dt);
    },
  };
}
