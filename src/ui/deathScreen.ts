/**
 * @file deathScreen.ts
 * @description Death overlay with cause message, lost-item list and respawn/quit bindings
 * @author Tomi-Tom
 */

// ─── DeathScreen — overlay shown when player health reaches 0 ────────────────

import { incrementDeathCount } from './debugScreen';

const screen = document.getElementById('screen-death');
const messageEl = document.getElementById('death-message');
const btnRespawn = document.getElementById('btn-respawn');
const btnQuit = document.getElementById('btn-death-quit');

let onRespawn: (() => void) | null = null;
let onQuit: (() => void) | null = null;

export type DeathCause =
  | 'zombie'
  | 'skeleton'
  | 'spider'
  | 'creeper'
  | 'fall'
  | 'lava'
  | 'drowning'
  | 'starvation'
  | 'explosion'
  | 'player'
  | 'unknown';

const CAUSE_MESSAGES: Record<DeathCause, string> = {
  zombie: 'Tué par un Zombie',
  skeleton: 'Abattu par un Squelette',
  spider: 'Tué par une Araignée',
  creeper: 'Explosé par un Creeper',
  fall: 'Chute fatale',
  lava: 'Brûlé dans la lave',
  drowning: 'Noyé',
  starvation: 'Mort de faim',
  explosion: 'Explosion fatale',
  player: 'Tué par un joueur',
  unknown: 'Mort mystérieuse',
};

/** Current death cause stored for respawn handling. */
let currentDeathCause: DeathCause = 'unknown';

export function getDeathCause(): DeathCause {
  return currentDeathCause;
}

export function showDeathScreen(
  message: string,
  cause?: DeathCause,
  lostItems?: { name: string; count: number }[],
): void {
  currentDeathCause = cause ?? 'unknown';
  incrementDeathCount();
  const causeText = cause ? CAUSE_MESSAGES[cause] : message;

  if (messageEl) {
    let html = `<span style="font-size:18px;">${causeText}</span>`;
    if (lostItems && lostItems.length > 0) {
      const list = lostItems
        .slice(0, 8)
        .map((i) => `${i.name} x${i.count}`)
        .join(', ');
      html += `<br><span style="color:#aaa;font-size:12px;margin-top:8px;display:block;">Objets perdus : ${list}</span>`;
    }
    messageEl.innerHTML = html;
  }
  screen?.classList.remove('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
}

export function hideDeathScreen(): void {
  screen?.classList.add('hidden');
}

export function isDeathScreenOpen(): boolean {
  return !!screen && !screen.classList.contains('hidden');
}

export function bindDeathScreen(respawnCb: () => void, quitCb: () => void): void {
  onRespawn = respawnCb;
  onQuit = quitCb;
}

btnRespawn?.addEventListener('click', () => onRespawn?.());
btnQuit?.addEventListener('click', () => onQuit?.());
