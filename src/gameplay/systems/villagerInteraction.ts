/**
 * @file villagerInteraction.ts
 * @description Look-cone villager targeting that opens the trade UI on right-click
 * @author Tomi-Tom
 */

// ─── Villager right-click interaction ────────────────────────────────────────
import type { EventBus } from '../../core/events/eventBus';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { villagerTags } from '../components/villagerTag';

const VILLAGER_TRADE_RANGE = 3;
const LOOK_DOT_THRESHOLD = 0.8;

interface LookDir {
  lookX: number;
  lookY: number;
  lookZ: number;
  eyeY: number;
  px: number;
  pz: number;
}

function computeLookDir(tf: { x: number; y: number; rx: number; ry: number }): LookDir {
  const cosPitch = Math.cos(tf.rx);
  return {
    lookX: -Math.sin(tf.ry) * cosPitch,
    lookY: -Math.sin(tf.rx),
    lookZ: -Math.cos(tf.ry) * cosPitch,
    eyeY: tf.y + 1.6,
    px: tf.x,
    pz: tf.y,
  };
}

function findBestVillager(look: LookDir, px: number, pz: number): number {
  const villagers = queryEntities([transforms, villagerTags]);
  let bestDist = VILLAGER_TRADE_RANGE + 1;
  let bestEntity = -1;
  for (const entity of villagers) {
    const tf = transforms.get(entity);
    const tag = villagerTags.get(entity);
    if (!tf || !tag || tag.profession === 'none' || tag.isChild) continue;
    const dx = tf.x - px,
      dy = tf.y + 0.9 - look.eyeY,
      dz = tf.z - pz;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist > VILLAGER_TRADE_RANGE || dist < 0.5) continue;
    const inv = 1 / dist;
    const dot = dx * inv * look.lookX + dy * inv * look.lookY + dz * inv * look.lookZ;
    if (dot >= LOOK_DOT_THRESHOLD && dist < bestDist) {
      bestDist = dist;
      bestEntity = entity;
    }
  }
  return bestEntity;
}

/** Returns true if a villager was interacted with. */
export function tryInteractVillager(
  playerTf: { x: number; y: number; z: number; rx: number; ry: number },
  bus: EventBus,
): boolean {
  const look = computeLookDir(playerTf);
  const entity = findBestVillager(look, playerTf.x, playerTf.z);
  if (entity < 0) return false;
  bus.emit('OpenVillagerTrade', { entity });
  return true;
}
