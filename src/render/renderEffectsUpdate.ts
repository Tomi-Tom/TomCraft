/**
 * @file renderEffectsUpdate.ts
 * @description Per-frame update of highlight, particles, ambient, weather, block lights and first-person hand
 * @author Tomi-Tom
 */

import type { EcsWorld } from '../core/ecs/world';
import type { ChunkManager } from '../world/chunk/chunkManager';
import type { RenderSystems } from './gameRenderer';
import { updateHighlight, updateGhostPreview } from './effects/blockHighlight';
import { updateParticles } from './effects/particles';
import { updateBlockLights } from './effects/blockLights';
import { updateAmbientEffects } from './effects/ambientEffects';
import { updateWeather, tryThunder } from './effects/weatherSystem';
import { updateFirstPersonHand } from './systems/firstPersonHand';
import {
  getBreakProgress,
  getLookTarget,
  getGhostTarget,
} from '../gameplay/systems/blockInteraction';
import { isCreative } from '../gameplay/systems/blockInteractionHelpers';
import { readBlock } from '../gameplay/systems/blockRaycast';
import { blockHardness } from '../gameplay/systems/blockInteractionHelpers';
import { getDaylightFactor } from '../gameplay/systems/dayNightSystem';
import { inputState } from '../gameplay/components/inputState';
import { updatePlaceBounce } from './effects/actionParticles';

export function updateEffects(
  rs: RenderSystems,
  ecs: EcsWorld,
  dt: number,
  playerPos?: { x: number; y: number; z: number },
  cm?: ChunkManager,
): void {
  const lookT = getLookTarget();
  const hardness = lookT && cm ? blockHardness(readBlock(lookT.x, lookT.y, lookT.z, cm)) : 0;
  updateHighlight(rs.hl, lookT, getBreakProgress(), hardness);
  updateGhostPreview(rs.hl, isCreative() ? getGhostTarget() : null);
  updateParticles(rs.particles, dt);
  updatePlaceBounce();
  if (playerPos) updateAmbientEffects(rs.ambient, dt, playerPos, getDaylightFactor());
  updateWeather(rs.weather, dt, playerPos, getDaylightFactor());
  tryThunder(rs.weather, dt);
  if (cm) updateBlockLights(rs.blockLights, cm, dt, playerPos);
  if (!inputState.thirdPerson) updateFirstPersonHand(rs.hand, ecs, dt);
  rs.hand.scene.visible = !inputState.thirdPerson;
}
