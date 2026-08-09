/**
 * @file portalTravelSystem.ts
 * @description Portal dwell timer triggering Nether/End dimension travel with post-travel cooldown
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import type { ChunkLoaderState } from '../../world/chunkLoader';
import { transforms } from '../components/transform';
import { playerTags } from '../components/playerTag';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';
import { BlockType } from '../../world/block/blockType';
import { DimensionId } from '../../world/dimension/dimensionId';
import { travelToDimension, type DimensionTravelContext } from './dimensionTravel';

/**
 * When a player stands inside a PORTAL block for this long, they travel to the
 * linked dimension. Vanilla uses ~4s with a progress bar; for TomCraft we use a
 * shorter 1.5s to keep the UX snappy in a web context.
 */
const PORTAL_TRAVEL_DELAY = 1.5;
/** Cooldown after traveling before the portal can trigger again (prevents
 *  immediate re-travel when spawning back on a portal in the target dim). */
const TRAVEL_COOLDOWN = 3.0;

export interface PortalTravelDeps {
  playerEntity: number;
  chunkManager: ChunkManager;
  loader: ChunkLoaderState;
  travelCtx: DimensionTravelContext;
  /**
   * Called after a successful travel so the render layer can dispose the old
   * dimension's meshes. The gameplay layer owns no THREE.Scene, so mesh
   * teardown is delegated to the caller (game.ts) via this hook.
   */
  onAfterTravel?: () => void;
}

let deps: PortalTravelDeps | null = null;
let portalTimer = 0;
let cooldown = 0;

export function setPortalTravelDeps(d: PortalTravelDeps): void {
  deps = d;
  // Rebind happens once per session; carrying a timer over from the previous
  // world would teleport the player on spawn.
  portalTimer = 0;
  cooldown = 0;
}

function blockAtPlayer(cm: ChunkManager, x: number, y: number, z: number): BlockType {
  const c = cm.get(worldToChunk(x), worldToChunk(z));
  return c ? c.getBlock(worldToLocal(x), Math.floor(y), worldToLocal(z)) : BlockType.AIR;
}

/** Portal block types that trigger dimension travel. */
const PORTAL_BLOCKS: ReadonlySet<BlockType> = new Set([BlockType.PORTAL, BlockType.END_PORTAL]);

/**
 * Resolve the destination dimension for a portal block, given the player's
 * current dimension. PORTAL links Overworld↔Nether (each side returns to the
 * other). END_PORTAL links Overworld↔End the same way (the return portal is
 * generated in the End). Returns null if the block isn't a travel portal.
 */
function portalDestination(block: BlockType, current: DimensionId): DimensionId | null {
  if (block === BlockType.PORTAL) {
    if (current === DimensionId.OVERWORLD) return DimensionId.NETHER;
    if (current === DimensionId.NETHER) return DimensionId.OVERWORLD;
    return null;
  }
  if (block === BlockType.END_PORTAL) {
    if (current === DimensionId.OVERWORLD) return DimensionId.END;
    if (current === DimensionId.END) return DimensionId.OVERWORLD;
    return null;
  }
  return null;
}

export function createPortalTravelSystem(): System {
  return {
    name: 'portalTravel',
    update(dt: number): void {
      if (!deps) return;
      if (cooldown > 0) {
        cooldown -= dt;
        return;
      }
      const tf = transforms.get(deps.playerEntity);
      const pt = playerTags.get(deps.playerEntity);
      if (!tf || !pt) return;
      const block = blockAtPlayer(deps.chunkManager, tf.x, tf.y, tf.z);
      if (!PORTAL_BLOCKS.has(block)) {
        portalTimer = 0;
        return;
      }
      const current = pt.dimension ?? DimensionId.OVERWORLD;
      const target = portalDestination(block, current);
      if (target === null || target === current) {
        portalTimer = 0;
        return;
      }
      portalTimer += dt;
      if (portalTimer >= PORTAL_TRAVEL_DELAY) {
        portalTimer = 0;
        cooldown = TRAVEL_COOLDOWN;
        if (travelToDimension(deps.travelCtx, target)) {
          deps.onAfterTravel?.();
        }
      }
    },
  };
}
