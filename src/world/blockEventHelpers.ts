/**
 * @file blockEventHelpers.ts
 * @description Break/death side effects: item drops, loot rolls, ore and mob XP, tile cleanup
 * @author Tomi-Tom
 */

import type { EcsWorld } from '../core/ecs/world';
import type { EventBus } from '../core/events/eventBus';
import { BlockType } from './block/blockType';
import { isFluid } from './block/blockRegistry';
import { transforms } from '../gameplay/components/transform';
import { playerTags } from '../gameplay/components/playerTag';
import { inventories } from '../gameplay/components/inventory';
import { mobTags } from '../gameplay/components/mobTag';
import { addXp } from '../gameplay/components/experience';
import { getEnchantLevel } from '../gameplay/data/enchantments';
import { getBlockDrops, getMobLoot, type LootEntry, rollLoot } from '../gameplay/data/lootTables';
import { queryEntities } from '../core/ecs/query';
import { velocities } from '../gameplay/components/velocity';
import { colliders } from '../gameplay/components/collider';
import { itemDrops } from '../gameplay/components/itemDrop';
import { removeTile, type ChestData, type FurnaceData } from './block/tileEntity';
import { unregisterSpawner } from '../gameplay/systems/spawnerSystem';
// Imported rather than redeclared: a second copy of this set is what let
// iron_golem drift out of NEUTRAL_MOBS and stop retaliating.
import { HOSTILE_MOBS } from '../gameplay/systems/behaviors/aiUtils';

const ORE_XP: Partial<Record<BlockType, number>> = {
  [BlockType.COAL_ORE]: 1,
  [BlockType.IRON_ORE]: 2,
  [BlockType.GOLD_ORE]: 3,
  [BlockType.DIAMOND_ORE]: 5,
};

function getPlayerEntity(): number | null {
  const players = queryEntities([transforms, playerTags]);
  return players.length > 0 ? players[0] : null;
}

export function getPlayerFortuneLevel(): number {
  const ps = queryEntities([transforms, playerTags]);
  if (ps.length === 0) return 0;
  const inv = inventories.get(ps[0]);
  if (!inv) return 0;
  for (let i = 27; i < 36; i++) {
    const s = inv.slots[i];
    if (s) return getEnchantLevel(s.enchantments, 'fortune');
  }
  return 0;
}

export function grantOreXp(blockType: BlockType, bus?: EventBus): void {
  const xpAmount = ORE_XP[blockType];
  if (!xpAmount) return;
  const player = getPlayerEntity();
  if (player === null) return;
  addXp(player, xpAmount);
  emitXpGained(player, bus);
}

export function grantMobXp(entity: number, bus?: EventBus): void {
  const mob = mobTags.get(entity);
  if (!mob) return;
  const player = getPlayerEntity();
  if (player === null) return;
  const xp = HOSTILE_MOBS.has(mob.mobType)
    ? 3 + Math.floor(Math.random() * 3)
    : 1 + Math.floor(Math.random() * 3);
  addXp(player, xp);
  emitXpGained(player, bus);
}

function emitXpGained(player: number, bus?: EventBus): void {
  if (!bus) return;
  const tf = transforms.get(player);
  if (tf) bus.emit('XpGained', { x: tf.x, y: tf.y, z: tf.z });
}

export function spawnItemDrop(
  ecs: EcsWorld,
  x: number,
  y: number,
  z: number,
  blockType: number,
): void {
  const e = ecs.spawn();
  const angle = Math.random() * Math.PI * 2;
  const hSpeed = 1.0 + Math.random() * 1.5;
  transforms.set(e, { x, y: y + 0.25, z, rx: 0, ry: 0, rz: 0 });
  velocities.set(e, { dx: Math.cos(angle) * hSpeed, dy: 3.0, dz: Math.sin(angle) * hSpeed });
  colliders.set(e, { width: 0.25, height: 0.25, depth: 0.25 });
  itemDrops.set(e, { blockType, count: 1, age: 0, bobOffset: Math.random() * Math.PI * 2 });
}

export function spawnLootDrops(
  ecs: EcsWorld,
  x: number,
  y: number,
  z: number,
  entries: LootEntry[],
  fortuneLevel = 0,
): void {
  for (const entry of entries) {
    let count = rollLoot(entry);
    if (fortuneLevel > 0 && count > 0) count *= 1 + fortuneLevel;
    for (let i = 0; i < count; i++) spawnItemDrop(ecs, x, y, z, entry.type);
  }
}

export function spawnMobDeathDrops(ecs: EcsWorld, entity: number): void {
  const tf = transforms.get(entity);
  const mob = mobTags.get(entity);
  if (!tf || !mob) return;
  const loot = getMobLoot(mob.mobType);
  spawnLootDrops(ecs, tf.x, tf.y + 0.5, tf.z, loot);
}

export function dropChestContents(ecs: EcsWorld, x: number, y: number, z: number): void {
  const tile = removeTile(x, y, z) as ChestData | undefined;
  if (!tile || tile.kind !== 'chest') return;
  for (const slot of tile.items)
    if (slot)
      for (let n = 0; n < slot.count; n++) spawnItemDrop(ecs, x + 0.5, y + 0.5, z + 0.5, slot.type);
}

export function dropFurnaceContents(ecs: EcsWorld, x: number, y: number, z: number): void {
  const tile = removeTile(x, y, z) as FurnaceData | undefined;
  if (!tile || tile.kind !== 'furnace') return;
  for (const slot of [tile.input, tile.fuel, tile.output])
    if (slot)
      for (let n = 0; n < slot.count; n++) spawnItemDrop(ecs, x + 0.5, y + 0.5, z + 0.5, slot.type);
}

export function dropBlockItems(ecs: EcsWorld, bt: number, x: number, y: number, z: number): void {
  if (bt <= 0 || isFluid(bt as BlockType)) return;
  const customDrops = getBlockDrops(bt as BlockType);
  if (customDrops)
    spawnLootDrops(ecs, x + 0.5, y + 0.5, z + 0.5, customDrops, getPlayerFortuneLevel());
  else
    spawnItemDrop(
      ecs,
      x + 0.5,
      y + 0.5,
      z + 0.5,
      bt === BlockType.BED_FOOT ? BlockType.BED_HEAD : bt,
    );
}

export function cleanupTileEntity(bt: number, x: number, y: number, z: number): void {
  if (bt === BlockType.SPAWNER) {
    removeTile(x, y, z);
    unregisterSpawner(x, y, z);
  }
  if (bt === BlockType.SIGN) removeTile(x, y, z);
}
