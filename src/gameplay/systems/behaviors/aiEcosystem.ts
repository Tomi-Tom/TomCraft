/**
 * @file aiEcosystem.ts
 * @description Ecosystem mob behaviors: sleep, eat, hunting styles (stealth/pack/ambush) and symbiosis
 * @author Tomi-Tom
 */

import { transforms } from '../../components/transform';
import { type MobTag } from '../../components/mobTag';
import { type AiStateName } from '../../components/aiState';
import { HUNT_STYLES, type HuntStyle } from '../../data/foodChain';
import { type Pos, type Pos2, type AiTimer, hDist, enterIdle } from './aiUtils';
import { steerToward } from './aiPathfinding';
import { alertPack } from './aiCombat';

export function doSleep(
  ai: { state: AiStateName; timer: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
): void {
  vel.dx = 0;
  vel.dz = 0;
  // Wake up when rested
  if (mob.fatigue < 20) {
    enterIdle(ai);
  }
}

export function doEat(
  ai: { state: AiStateName; timer: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  _dt: number,
): void {
  vel.dx = 0;
  vel.dz = 0;
  if (ai.timer <= 0) {
    mob.hunger = Math.max(0, mob.hunger - 30);
    enterIdle(ai);
  }
}

export function doHunt(
  ai: AiTimer & { nearestPrey: number | null; targetEntity: number | null; state: AiStateName },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  entity: number,
  _dt: number,
): void {
  if (ai.nearestPrey === null) {
    enterIdle(ai);
    return;
  }
  const preyTf = transforms.get(ai.nearestPrey);
  if (!preyTf) {
    ai.nearestPrey = null;
    enterIdle(ai);
    return;
  }

  const d = hDist(tf, preyTf);
  const style: HuntStyle = HUNT_STYLES[mob.mobType] ?? 'standard';

  // If prey within 2 blocks, transition to attack
  if (d < 2) {
    ai.state = 'attack';
    ai.targetEntity = ai.nearestPrey;
    return;
  }

  switch (style) {
    case 'stealth': {
      // Fox: slow approach at distance, sprint burst close
      const speed = d > 4 ? mob.moveSpeed * 0.3 : mob.moveSpeed * 1.5;
      steerToward(tf, vel, preyTf, speed, ai);
      break;
    }
    case 'pack': {
      // Wolf: flanking offset based on entity ID parity
      const flankSign = entity % 2 === 0 ? 1 : -1;
      const baseAngle = Math.atan2(preyTf.z - tf.z, preyTf.x - tf.x);
      const flankAngle = baseAngle + flankSign * (Math.PI / 4); // +-45 degrees
      const flankTarget: Pos2 = {
        x: preyTf.x + Math.cos(flankAngle + Math.PI) * 3,
        z: preyTf.z + Math.sin(flankAngle + Math.PI) * 3,
      };
      // If close enough to flanking position or close to prey, go direct
      const flankDist = hDist(tf, flankTarget);
      if (flankDist < 2 || d < 4) {
        steerToward(tf, vel, preyTf, mob.moveSpeed, ai);
      } else {
        steerToward(tf, vel, flankTarget, mob.moveSpeed, ai);
      }
      // Alert pack
      alertPack(entity);
      break;
    }
    case 'ambush': {
      // Snake: stay still until prey < 2.5 blocks, then burst
      if (d > 2.5) {
        vel.dx = 0;
        vel.dz = 0;
        ai.targetRy = Math.atan2(-(preyTf.x - tf.x), -(preyTf.z - tf.z));
      } else {
        steerToward(tf, vel, preyTf, mob.moveSpeed * 1.5, ai);
      }
      break;
    }
    case 'charge': {
      // Bear: direct at full speed
      steerToward(tf, vel, preyTf, mob.moveSpeed, ai);
      break;
    }
    default: {
      // Standard: direct chase
      steerToward(tf, vel, preyTf, mob.moveSpeed, ai);
      break;
    }
  }
}

export function doSymbiosis(
  ai: AiTimer & {
    symbiosisTarget: {
      type: string;
      entity: number | null;
      block: { x: number; y: number; z: number } | null;
    } | null;
    symbiosisTimer: number;
    state: AiStateName;
  },
  tf: Pos & { ry: number },
  vel: { dx: number; dy: number; dz: number },
  dt: number,
): void {
  vel.dx = 0;
  vel.dz = 0;

  if (!ai.symbiosisTarget) {
    enterIdle(ai);
    return;
  }

  ai.symbiosisTimer -= dt;
  if (ai.symbiosisTimer <= 0) {
    enterIdle(ai);
    return;
  }

  const st = ai.symbiosisTarget;

  switch (st.type) {
    case 'ride': {
      // Follow partner mob position, y offset +1.0
      if (st.entity !== null) {
        const partnerTf = transforms.get(st.entity);
        if (partnerTf) {
          tf.x = partnerTf.x;
          tf.z = partnerTf.z;
          tf.y = partnerTf.y + 1.0;
        } else {
          enterIdle(ai);
        }
      }
      break;
    }
    case 'pollinate': {
      // Orbit target block (circular path, radius 1.5)
      if (st.block) {
        const elapsed = ai.symbiosisTimer; // use as phase
        const angle = elapsed * 2; // orbiting speed
        tf.x = st.block.x + 0.5 + Math.cos(angle) * 1.5;
        tf.z = st.block.z + 0.5 + Math.sin(angle) * 1.5;
        tf.y = st.block.y + 1.0;
        ai.targetRy = angle + Math.PI / 2;
      }
      break;
    }
    case 'school': {
      // Align direction with partner fish
      if (st.entity !== null) {
        const partnerTf = transforms.get(st.entity);
        if (partnerTf) {
          ai.targetRy = (partnerTf as Pos & { ry: number }).ry ?? 0;
          const angle = Math.atan2(partnerTf.z - tf.z, partnerTf.x - tf.x);
          const d = hDist(tf, partnerTf);
          if (d > 2) {
            vel.dx = Math.cos(angle) * 1.5;
            vel.dz = Math.sin(angle) * 1.5;
          }
        }
      }
      break;
    }
    default: {
      // Stop movement
      vel.dx = 0;
      vel.dz = 0;
      break;
    }
  }
}
