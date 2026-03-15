// ─── DeathScreen — overlay shown when player health reaches 0 ────────────────

const screen = document.getElementById('screen-death');
const messageEl = document.getElementById('death-message');
const btnRespawn = document.getElementById('btn-respawn');
const btnQuit = document.getElementById('btn-death-quit');

let onRespawn: (() => void) | null = null;
let onQuit: (() => void) | null = null;

export function showDeathScreen(message: string): void {
  if (messageEl) messageEl.textContent = message;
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
