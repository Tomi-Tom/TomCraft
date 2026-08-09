/**
 * @file bedHelpers.ts
 * @description Bed head/foot placement and breaking, plus sleep interaction setting the spawn point
 * @author Tomi-Tom
 */

import type { EventBus } from '../../core/events/eventBus';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { BlockType } from '../../world/block/blockType';
import { readBlock, writeBlock, writeMeta, readMeta } from './blockRaycast';
import { colliders } from '../components/collider';
import { getDaylightFactor, setGameTime } from './dayNightSystem';
import { setPlayerSpawnPoint } from './spawnPointStore';
import { triggerSleepTransition } from '../../ui/sleepTransition';

type PlayerRef = { entity: number; tf: { x: number; y: number; z: number; ry?: number } };

/** Direction offsets for rotations 0-3: +Z, +X, -Z, -X */
const ROT_DX = [0, 1, 0, -1];
const ROT_DZ = [1, 0, -1, 0];

/** Convert player yaw (radians) to rotation (0-3). */
function yawToRotation(yaw: number): number {
  const deg = ((((-yaw * 180) / Math.PI) % 360) + 360) % 360;
  if (deg >= 315 || deg < 45) return 0;
  if (deg >= 45 && deg < 135) return 1;
  if (deg >= 135 && deg < 225) return 2;
  return 3;
}

/** Place a bed (head + foot). Returns false if placement blocked. */
export function tryPlaceBed(
  px: number,
  py: number,
  pz: number,
  player: PlayerRef,
  chunks: ChunkManager,
  overlapsAABB: (
    bx: number,
    by: number,
    bz: number,
    tf: PlayerRef['tf'],
    col: { width: number; height: number },
  ) => boolean,
): boolean {
  const rot = yawToRotation(player.tf.ry ?? 0);
  const fx = px + ROT_DX[rot],
    fz = pz + ROT_DZ[rot];
  if (readBlock(fx, py, fz, chunks) !== BlockType.AIR) return false;
  const col = colliders.get(player.entity);
  if (col && overlapsAABB(fx, py, fz, player.tf, col)) return false;
  writeBlock(px, py, pz, BlockType.BED_HEAD, chunks);
  writeBlock(fx, py, fz, BlockType.BED_FOOT, chunks);
  writeMeta(px, py, pz, rot, chunks);
  writeMeta(fx, py, fz, rot, chunks);
  return true;
}

/** Remove the paired bed block when one half is broken. */
export function breakBedPartner(
  x: number,
  y: number,
  z: number,
  block: BlockType,
  chunks: ChunkManager,
): void {
  const rot = readMeta(x, y, z, chunks);
  const dx = ROT_DX[rot],
    dz = ROT_DZ[rot];
  if (block === BlockType.BED_HEAD) {
    const fx = x + dx,
      fz = z + dz;
    if (readBlock(fx, y, fz, chunks) === BlockType.BED_FOOT) {
      writeBlock(fx, y, fz, BlockType.AIR, chunks);
    }
  } else {
    const hx = x - dx,
      hz = z - dz;
    if (readBlock(hx, y, hz, chunks) === BlockType.BED_HEAD) {
      writeBlock(hx, y, hz, BlockType.AIR, chunks);
    }
  }
}

/** Show a temporary action message at top-center of screen. */
function showActionMessage(text: string): void {
  let el = document.getElementById('action-message');
  if (!el) {
    el = document.createElement('div');
    el.id = 'action-message';
    el.style.cssText =
      'position:fixed;top:60px;left:50%;transform:translateX(-50%);' +
      "font-family:'VT323','Courier New',monospace;font-size:18px;" +
      'color:rgba(220,170,60,0.9);text-shadow:0 0 6px rgba(0,0,0,0.8),1px 1px 0 #000;' +
      'background:rgba(0,0,0,0.4);padding:4px 16px;border-radius:4px;' +
      'border:1px solid rgba(184,142,74,0.2);pointer-events:none;z-index:50;' +
      'opacity:0;transition:opacity 0.3s ease;';
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.style.opacity = '1';
  const e = el as HTMLElement & { _timer?: ReturnType<typeof setTimeout> };
  clearTimeout(e._timer);
  e._timer = setTimeout(() => {
    if (el) el.style.opacity = '0';
  }, 2000);
}

/** Right-click a bed: set spawn, skip night if possible. */
export function interactBed(x: number, y: number, z: number, bus: EventBus): void {
  setPlayerSpawnPoint(x, y + 1, z);
  if (getDaylightFactor() < 0.3) {
    triggerSleepTransition(() => {
      setGameTime(0.0);
      bus.emit('BedSlept', { x, y, z });
    });
    showActionMessage('Point de réapparition défini');
  } else {
    showActionMessage('Tu ne peux dormir que la nuit');
  }
}
