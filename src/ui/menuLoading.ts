/** Loading screen helpers extracted from Menu class.
 *
 * @author Tomi-Tom
 */

const TIPS = [
  'Generation du terrain en cours...',
  'Astuce : maintenez Shift pour ne pas tomber.',
  'Astuce : clic droit sur un etabli pour crafter en 3x3.',
  'Astuce : double-tapez Ctrl pour sprinter.',
  'Conseil : craftez des outils en pierre des que possible.',
];

function el(id: string): HTMLElement | null {
  return document.getElementById(id);
}

export function setLoadingProgress(cur: number, total: number): void {
  const pct = Math.round((cur / Math.max(total, 1)) * 100);
  const f = el('loading-bar-fill');
  if (f) f.style.width = `${pct}%`;
  const p = el('loading-progress');
  const remaining = Math.max(total - cur, 0);
  if (p)
    p.textContent =
      cur === 0 ? 'Generating terrain...' : `${pct}% -- ${remaining} chunks remaining`;
}

export interface TipState {
  timer: ReturnType<typeof setInterval> | null;
  idx: number;
}

export function createTipState(): TipState {
  return { timer: null, idx: 0 };
}

function showTip(state: TipState): void {
  const e = el('loading-tip');
  if (!e) return;
  e.style.opacity = '0';
  setTimeout(() => {
    e.textContent = TIPS[state.idx];
    e.style.opacity = '1';
  }, 230);
}

export function startTips(state: TipState): void {
  stopTips(state);
  state.idx = Math.floor(Math.random() * TIPS.length);
  showTip(state);
  state.timer = setInterval(() => {
    state.idx = (state.idx + 1) % TIPS.length;
    showTip(state);
  }, 3000);
}

export function stopTips(state: TipState): void {
  if (state.timer !== null) {
    clearInterval(state.timer);
    state.timer = null;
  }
}
