import type { EventBus } from './core/events/eventBus';
import type { RenderSystems } from './render/gameRenderer';
import { setTNTParticles } from './gameplay/systems/tntSystem';
import { setProjectileParticles } from './gameplay/systems/projectileSystem';
import { initActionParticles } from './render/effects/actionParticles';
import { initMinimap } from './ui/minimap';
import { initRemotePlayerRenderer } from './render/systems/remotePlayerRenderer';
import { initTutorial } from './ui/tutorialOverlay';
import { initItemTooltip } from './ui/itemTooltip';
import { initSaveIndicator } from './ui/saveIndicator';
import { registerAchievementTriggers } from './gameplay/systems/achievementTriggers';

export function initGameSubsystems(rs: RenderSystems, bus: EventBus): void {
  registerAchievementTriggers(bus);
  setTNTParticles(rs.particles);
  setProjectileParticles(rs.particles);
  initActionParticles(bus, rs.particles);
  initMinimap();
  initRemotePlayerRenderer(rs.scenes.worldScene);
  initTutorial();
  initItemTooltip();
  initSaveIndicator();
}
