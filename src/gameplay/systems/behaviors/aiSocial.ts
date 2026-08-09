/**
 * @file aiSocial.ts
 * @description Social mob behaviors: curious approach, socialize, return home, guard territory, perch
 * @author Tomi-Tom
 */

import { transforms } from '../../components/transform';
import { type MobTag } from '../../components/mobTag';
import { type AiStateName } from '../../components/aiState';
import { type Pos, type Pos2, type AiTimer, hDist, enterIdle } from './aiUtils';
import { steerToward } from './aiPathfinding';

export function doCurious(
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  pp: Pos2 | null,
  dist: number,
  ai?: AiTimer,
): void {
  if (!pp || dist < 0.001) return;
  steerToward(tf, vel, pp, mob.moveSpeed * 0.3, ai);
}

export function doSocialize(
  ai: AiTimer & { targetEntity: number | null },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
): void {
  vel.dx = 0;
  vel.dz = 0;
  // Face target entity
  if (ai.targetEntity !== null) {
    const otherTf = transforms.get(ai.targetEntity);
    if (otherTf) {
      ai.targetRy = Math.atan2(-(otherTf.x - tf.x), -(otherTf.z - tf.z));
    }
  }
  if (ai.timer <= 0) {
    enterIdle(ai);
  }
}

export function doReturnHome(
  ai: AiTimer,
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
): void {
  const home: Pos2 = { x: mob.homeX, z: mob.homeZ };
  const d = hDist(tf, home);
  if (d < mob.territoryRadius * 0.5) {
    enterIdle(ai);
    return;
  }
  steerToward(tf, vel, home, mob.moveSpeed * 0.6, ai);
}

export function doGuardTerritory(
  ai: AiTimer & {
    targetEntity: number | null;
    territoryIntruder: number | null;
    state: AiStateName;
  },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
): void {
  if (ai.territoryIntruder === null) {
    enterIdle(ai);
    return;
  }
  const intruderTf = transforms.get(ai.territoryIntruder);
  if (!intruderTf) {
    ai.territoryIntruder = null;
    enterIdle(ai);
    return;
  }
  const d = hDist(tf, intruderTf);
  if (d <= 2) {
    ai.state = 'attack';
    ai.targetEntity = ai.territoryIntruder;
  } else {
    steerToward(tf, vel, intruderTf, mob.moveSpeed, ai);
  }
}

export function doPerch(ai: AiTimer, vel: { dx: number; dz: number }): void {
  vel.dx = 0;
  vel.dz = 0;
  if (ai.timer <= 0) {
    enterIdle(ai);
  }
}
