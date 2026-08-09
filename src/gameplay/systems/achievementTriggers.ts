/**
 * Wires game events to achievement unlocks.
 *
 * @author Tomi-Tom
 */

import type { EventBus } from '../../core/events/eventBus';
import { BlockType } from '../../world/block/blockType';
import { initAchievements, unlockAchievement, hasAchievement } from './achievementSystem';
import { getDaylightFactor } from './dayNightSystem';

let nightStartTime = 0;
let wasNight = false;
let tickCount = 0;

export function registerAchievementTriggers(bus: EventBus): void {
  initAchievements();

  bus.on<{ x: number; y: number; z: number; blockType?: number }>('BlockBroken', (ev) => {
    const bt = ev.blockType as BlockType | undefined;
    if (bt === BlockType.WOOD_OAK || bt === BlockType.WOOD_BIRCH || bt === BlockType.WOOD_SPRUCE)
      unlockAchievement('first_wood');
    if (bt === BlockType.STONE || bt === BlockType.COBBLESTONE) unlockAchievement('first_stone');
    if (bt === BlockType.DIAMOND_ORE) unlockAchievement('first_diamond');
    if (bt === BlockType.IRON_ORE) unlockAchievement('first_iron');
  });

  bus.on<{ x: number; y: number; z: number; blockType?: number }>('BlockPlaced', (ev) => {
    const bt = ev.blockType as BlockType | undefined;
    if (bt === BlockType.REDSTONE_DUST || bt === BlockType.REDSTONE_TORCH)
      unlockAchievement('first_redstone');
  });

  bus.on('ItemCrafted', () => unlockAchievement('first_craft'));

  bus.on('FurnaceSmelt', () => unlockAchievement('first_furnace'));

  bus.on('EntityDied', (ev: { entity: number; killedByPlayer?: boolean }) => {
    if (ev.killedByPlayer) unlockAchievement('first_kill');
  });

  bus.on('VillagerTraded', () => unlockAchievement('first_trade'));

  bus.on('ItemEnchanted', () => unlockAchievement('first_enchant'));
}

/** Call from the game tick to check time-based achievements. */
export function checkTimeAchievements(): void {
  tickCount++;
  if (tickCount % 60 !== 0) return; // Check every ~1 second

  if (!hasAchievement('first_night')) {
    const dl = getDaylightFactor();
    const isNight = dl < 0.2;
    if (isNight && !wasNight) {
      nightStartTime = Date.now();
      wasNight = true;
    } else if (!isNight && wasNight) {
      // Survived the night if more than 2 minutes passed
      if (Date.now() - nightStartTime > 120_000) {
        unlockAchievement('first_night');
      }
      wasNight = false;
    }
  }
}
