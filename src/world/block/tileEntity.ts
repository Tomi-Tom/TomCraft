/**
 * @file tileEntity.ts
 * @description Tile-entity store keyed by world position, with factories and JSON serialization
 * @author Tomi-Tom
 */

import type { InventorySlot } from '../../gameplay/components/inventory';

// ─── Tile entity data types ──────────────────────────────────────────────────

export interface ChestData {
  kind: 'chest';
  items: Array<InventorySlot | null>;
}

export interface FurnaceData {
  kind: 'furnace';
  input: InventorySlot | null;
  fuel: InventorySlot | null;
  output: InventorySlot | null;
  fuelTime: number;
  cookTime: number;
  maxFuelTime: number;
}

export interface SpawnerData {
  kind: 'spawner';
  mobType: string;
  cooldown: number;
}

export interface SignData {
  kind: 'sign';
  lines: string[];
}

export interface RepeaterData {
  kind: 'repeater';
  delay: 1 | 2 | 3 | 4;
  locked: boolean;
}

export interface ComparatorData {
  kind: 'comparator';
  mode: 'compare' | 'subtract';
}

export interface DispenserData {
  kind: 'dispenser';
  items: Array<InventorySlot | null>;
}

export type TileData =
  | ChestData
  | FurnaceData
  | SpawnerData
  | SignData
  | RepeaterData
  | ComparatorData
  | DispenserData;

// ─── Global tile entity store (keyed by "wx,wy,wz") ─────────────────────────

const store = new Map<string, TileData>();

function key(wx: number, wy: number, wz: number): string {
  return `${wx},${wy},${wz}`;
}

export function getTile(wx: number, wy: number, wz: number): TileData | undefined {
  return store.get(key(wx, wy, wz));
}

export function setTile(wx: number, wy: number, wz: number, data: TileData): void {
  store.set(key(wx, wy, wz), data);
}

export function removeTile(wx: number, wy: number, wz: number): TileData | undefined {
  const k = key(wx, wy, wz);
  const data = store.get(k);
  store.delete(k);
  return data;
}

export function createChest(): ChestData {
  return { kind: 'chest', items: new Array(27).fill(null) as null[] };
}

export function createFurnace(): FurnaceData {
  return {
    kind: 'furnace',
    input: null,
    fuel: null,
    output: null,
    fuelTime: 0,
    cookTime: 0,
    maxFuelTime: 0,
  };
}

export function createSpawner(mobType: string): SpawnerData {
  return { kind: 'spawner', mobType, cooldown: 20 + Math.random() * 20 };
}

export function createSign(): SignData {
  return { kind: 'sign', lines: ['', '', '', ''] };
}

export function createRepeater(): RepeaterData {
  return { kind: 'repeater', delay: 1, locked: false };
}

export function createComparator(): ComparatorData {
  return { kind: 'comparator', mode: 'compare' };
}

export function createDispenser(): DispenserData {
  return { kind: 'dispenser', items: new Array(9).fill(null) as null[] };
}

// ─── Serialization for IndexedDB persistence ────────────────────────────────

export interface SerializedTileEntities {
  entries: Array<{ key: string; data: TileData }>;
}

export function serializeTiles(chunkWx: number, chunkWz: number, w: number, d: number): string {
  const result: Array<{ key: string; data: TileData }> = [];
  for (const [k, v] of store) {
    const [wx, , wz] = k.split(',').map(Number);
    if (wx >= chunkWx && wx < chunkWx + w && wz >= chunkWz && wz < chunkWz + d) {
      result.push({ key: k, data: v });
    }
  }
  return JSON.stringify({ entries: result });
}

export function deserializeTiles(json: string): void {
  const parsed = JSON.parse(json) as SerializedTileEntities;
  for (const { key: k, data } of parsed.entries) store.set(k, data);
}

export function clearAllTiles(): void {
  store.clear();
}
