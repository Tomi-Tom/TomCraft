/** Mob idle sound timer logic, extracted from soundSystem.
 *
 * @author Tomi-Tom
 */

import { transforms } from '../gameplay/components/transform.js';
import { playerTags } from '../gameplay/components/playerTag.js';
import { mobTags } from '../gameplay/components/mobTag.js';
import { queryEntities } from '../core/ecs/query.js';
import { playSound } from './audioEngine.js';
import { MOB_SOUND_MAP } from './soundMappings.js';

const idleTimers = new Map<number, number>();

function randomDelay(): number {
  return 4 + Math.random() * 8;
}

export function updateMobIdles(dt: number): void {
  const players = queryEntities([transforms, playerTags]);
  if (players.length === 0) return;
  const ptf = transforms.get(players[0]);
  if (!ptf) return;
  for (const [id] of idleTimers) if (!mobTags.has(id)) idleTimers.delete(id);
  for (const e of queryEntities([transforms, mobTags])) {
    const mt = mobTags.get(e),
      tf = transforms.get(e);
    if (!mt || !tf) continue;
    const dx = tf.x - ptf.x,
      dz = tf.z - ptf.z,
      d2 = dx * dx + dz * dz;
    if (d2 > 576) continue; // 24^2
    let t = idleTimers.get(e) ?? randomDelay();
    t -= dt;
    if (t <= 0) {
      const s = MOB_SOUND_MAP[mt.mobType]?.idle;
      if (s) playSound(s, Math.max(0.1, 1 - Math.sqrt(d2) / 24) * 0.5, 0.1, 'mobIdle');
      t = randomDelay();
    }
    idleTimers.set(e, t);
  }
}
