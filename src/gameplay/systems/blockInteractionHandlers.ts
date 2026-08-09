/**
 * @file blockInteractionHandlers.ts
 * @description Right-click handlers for functional and redstone blocks, held items, and sign text display
 * @author Tomi-Tom
 */

import type { EventBus } from '../../core/events/eventBus';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import type { BlockUpdateScheduler } from '../../world/blockUpdateScheduler';
import type { RayHit } from './blockRaycast';
import { writeBlock } from './blockRaycast';
import { BlockType } from '../../world/block/blockType';
import { activateTNT } from './tntSystem';
import { inventories } from '../components/inventory';
import { playerTags } from '../components/playerTag';
import {
  getTile,
  setTile,
  type SignData,
  type RepeaterData,
  type ComparatorData,
} from '../../world/block/tileEntity';
import { tryPlaceBoat, tryInteractBoat } from './boatSystem';
import { toggleLever, activateButton } from './redstoneComponents';
import { tryIgniteAt } from './portalSystem';
import { tryIgniteEndPortalAt } from './endPortalSystem';
import { DimensionId } from '../../world/dimension/dimensionId';

let _scheduler: BlockUpdateScheduler | null = null;
export function setRedstoneScheduler(s: BlockUpdateScheduler): void {
  _scheduler = s;
}

const HOTBAR_OFFSET = 27;

/** Handle clicks on functional blocks (crafting table, chest, furnace, enchanting table, TNT). Returns true if handled. */
export function handleClickedBlock(
  clicked: BlockType,
  hit: RayHit,
  chunks: ChunkManager,
  bus: EventBus,
): boolean {
  if (clicked === BlockType.CRAFTING_TABLE) {
    bus.emit('OpenCraftingTable', {});
    return true;
  }
  if (clicked === BlockType.CHEST) {
    bus.emit('OpenChest', { x: hit.x, y: hit.y, z: hit.z });
    return true;
  }
  if (clicked === BlockType.ENCHANTING_TABLE) {
    bus.emit('OpenEnchant', {});
    return true;
  }
  if (clicked === BlockType.FURNACE || clicked === BlockType.FURNACE_LIT) {
    bus.emit('OpenFurnace', { x: hit.x, y: hit.y, z: hit.z });
    return true;
  }
  if (clicked === BlockType.TNT) {
    writeBlock(hit.x, hit.y, hit.z, BlockType.AIR, chunks);
    bus.emit('BlockBroken', { x: hit.x, y: hit.y, z: hit.z, blockType: BlockType.TNT });
    activateTNT(hit.x, hit.y, hit.z, 4.0);
    return true;
  }
  if (handleRedstoneBlock(clicked, hit, chunks, bus)) return true;
  return false;
}

function handleRedstoneBlock(
  clicked: BlockType,
  hit: RayHit,
  chunks: ChunkManager,
  bus: EventBus,
): boolean {
  if (clicked === BlockType.LEVER) {
    toggleLever(hit.x, hit.y, hit.z, chunks, bus);
    return true;
  }
  if (clicked === BlockType.BUTTON_STONE || clicked === BlockType.BUTTON_WOOD) {
    if (_scheduler) activateButton(hit.x, hit.y, hit.z, chunks, _scheduler, bus);
    return true;
  }
  if (clicked === BlockType.REPEATER || clicked === BlockType.REPEATER_ON) {
    cycleRepeaterDelay(hit.x, hit.y, hit.z);
    return true;
  }
  if (clicked === BlockType.COMPARATOR || clicked === BlockType.COMPARATOR_ON) {
    toggleComparatorMode(hit.x, hit.y, hit.z);
    return true;
  }
  return false;
}

function cycleRepeaterDelay(x: number, y: number, z: number): void {
  const tile = getTile(x, y, z) as RepeaterData | undefined;
  if (!tile || tile.kind !== 'repeater') return;
  tile.delay = ((tile.delay % 4) + 1) as 1 | 2 | 3 | 4;
  setTile(x, y, z, tile);
}

function toggleComparatorMode(x: number, y: number, z: number): void {
  const tile = getTile(x, y, z) as ComparatorData | undefined;
  if (!tile || tile.kind !== 'comparator') return;
  tile.mode = tile.mode === 'compare' ? 'subtract' : 'compare';
  setTile(x, y, z, tile);
}

/** Handle held-item interactions (boat interact/place). Returns true if handled. */
export function handleHeldItem(
  hit: RayHit,
  player: {
    entity: number;
    tf: { x: number; y: number; z: number; rx: number; ry: number; rz: number };
  },
  chunks: ChunkManager,
  activeHotbarSlot: number,
): boolean {
  if (tryInteractBoat(hit, player.tf, chunks)) return true;
  const inv = inventories.get(player.entity);
  const heldSlot = inv?.slots[HOTBAR_OFFSET + activeHotbarSlot];
  if (heldSlot?.type === BlockType.BOAT && tryPlaceBoat(hit, chunks)) {
    if (!playerTags.get(player.entity)?.creative) {
      heldSlot.count -= 1;
      if (heldSlot.count <= 0 && inv) inv.slots[HOTBAR_OFFSET + activeHotbarSlot] = null;
    }
    return true;
  }
  // Flint acts as a flint-and-steel stand-in: right-clicking a block adjacent
  // to a valid portal frame ignites the interior. Nether portal = obsidian
  // frame; End portal = End Portal Frame ring at ground level.
  if (heldSlot?.type === BlockType.FLINT) {
    const dimension = playerTags.get(player.entity)?.dimension ?? DimensionId.OVERWORLD;
    const target = { x: hit.x + hit.nx, y: hit.y + hit.ny, z: hit.z + hit.nz };
    if (tryIgniteAt(chunks, target.x, target.y, target.z, dimension)) return true;
    if (tryIgniteEndPortalAt(chunks, target.x, target.y, target.z, dimension)) return true;
  }
  return false;
}

export function showSignText(x: number, y: number, z: number): void {
  const tile = getTile(x, y, z) as SignData | undefined;
  if (!tile || tile.kind !== 'sign') return;
  const text = tile.lines.filter((l) => l.length > 0).join(' | ');
  const el = document.getElementById('block-name');
  if (el && text.length > 0) {
    el.textContent = text;
    el.classList.remove('hidden');
    setTimeout(() => el.classList.add('hidden'), 3000);
  }
}
