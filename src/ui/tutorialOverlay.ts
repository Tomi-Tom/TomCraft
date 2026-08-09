/**
 * First-play tutorial: contextual tips for the first 5 minutes.
 * Persists dismissal in localStorage so it never shows again.
 *
 * @author Tomi-Tom
 */

const STORAGE_KEY = 'tomcraft_tutorial_done';
const TIPS = [
  { key: 'WASD', text: 'pour se déplacer', delay: 0 },
  { key: 'Souris', text: 'pour regarder autour', delay: 5 },
  { key: 'Clic gauche', text: 'pour miner un bloc', delay: 15 },
  { key: 'Clic droit', text: 'pour placer un bloc', delay: 30 },
  { key: 'E', text: "pour ouvrir l'inventaire", delay: 60 },
  { key: 'Espace', text: 'pour sauter', delay: 90 },
  { key: 'Shift', text: "pour s'accroupir", delay: 120 },
  { key: 'Double Ctrl', text: 'pour sprinter', delay: 150 },
];

let container: HTMLDivElement | null = null;
let timer = 0;
let currentTip = 0;
let dismissed = false;

export function initTutorial(): void {
  if (localStorage.getItem(STORAGE_KEY) === 'true') {
    dismissed = true;
    return;
  }

  container = document.createElement('div');
  container.id = 'tutorial-overlay';
  container.style.cssText =
    'position:fixed;bottom:120px;left:50%;transform:translateX(-50%);z-index:15;' +
    'pointer-events:none;text-align:center;';
  document.body.appendChild(container);
}

export function updateTutorial(dt: number): void {
  if (dismissed || !container) return;

  timer += dt;

  // Auto-dismiss after 5 minutes
  if (timer > 300) {
    dismissTutorial();
    return;
  }

  // Show next tip when its delay is reached
  if (currentTip < TIPS.length && timer >= TIPS[currentTip].delay) {
    showTip(TIPS[currentTip]);
    currentTip++;
  }
}

function showTip(tip: { key: string; text: string }): void {
  if (!container) return;
  const el = document.createElement('div');
  el.style.cssText =
    'background:rgba(0,0,0,0.75);color:#fff;padding:8px 16px;border-radius:6px;' +
    'font-family:monospace;font-size:14px;margin-top:6px;display:inline-block;' +
    'transition:opacity 1s;';
  el.innerHTML = `<span style="color:#ffd700;font-weight:bold;">[${tip.key}]</span> ${tip.text}`;
  container.appendChild(el);

  // Fade out after 8 seconds
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 1000);
  }, 8000);
}

export function dismissTutorial(): void {
  dismissed = true;
  localStorage.setItem(STORAGE_KEY, 'true');
  container?.remove();
  container = null;
}
