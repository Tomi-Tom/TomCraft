/**
 * @file crosshairUI.ts
 * @description Crosshair state: target/breaking classes and movement-driven spread animation
 * @author Tomi-Tom
 */

import { getBreakProgress, getLookTarget } from '../gameplay/systems/blockInteraction';
import { queryEntities } from '../core/ecs/query';
import { transforms } from '../gameplay/components/transform';
import { playerTags } from '../gameplay/components/playerTag';
import { velocities } from '../gameplay/components/velocity';
import { groundedMap } from '../gameplay/systems/collisionSystem';

const el = document.getElementById('crosshair');
let spread = 1;

function getTarget(sprinting: boolean, crouching: boolean): number {
  const players = queryEntities([transforms, playerTags]);
  if (players.length === 0) return 1;
  const vel = velocities.get(players[0]);
  const grounded = groundedMap.get(players[0]) ?? true;
  const hSpeed = vel ? Math.sqrt(vel.dx * vel.dx + vel.dz * vel.dz) : 0;
  let s = 1 + Math.min(hSpeed * 0.06, 0.15);
  if (sprinting) s += 0.1;
  if (!grounded) s += 0.12;
  if (crouching) s = Math.max(1, s - 0.15);
  return s;
}

export function updateCrosshair(dt: number, sprinting: boolean, crouching: boolean): void {
  if (!el) return;
  const targeting = getLookTarget() !== null;
  const breaking = getBreakProgress() > 0.01;
  el.classList.toggle('targeting', targeting && !breaking);
  el.classList.toggle('breaking', breaking);
  const target = getTarget(sprinting, crouching);
  spread += (target - spread) * Math.min(1, dt * 10);
  el.style.setProperty('--spread', String(spread));
}
