/**
 * @file compass.ts
 * @description HUD compass strip showing cardinal directions, scrolled and highlighted by player yaw
 * @author Tomi-Tom
 */

// ─── Compass — horizontal direction strip at top center of HUD ──────────────

const DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
const DEG_PER_DIR = 360 / DIRECTIONS.length;
const STRIP_WIDTH = 180;
const TOTAL_WIDTH = STRIP_WIDTH * 3;

let strip: HTMLElement | null = null;

export function initCompass(): void {
  const container = document.getElementById('screen-hud');
  if (!container) return;

  const wrapper = document.createElement('div');
  wrapper.id = 'compass-bar';
  setWrapperStyle(wrapper);

  const tick = document.createElement('div');
  setTickStyle(tick);
  wrapper.appendChild(tick);

  strip = document.createElement('div');
  strip.style.cssText = buildStripCss();
  fillStrip(strip);
  wrapper.appendChild(strip);
  container.appendChild(wrapper);
}

function setWrapperStyle(el: HTMLElement): void {
  el.style.cssText =
    `position:fixed;top:4px;left:50%;transform:translateX(-50%);` +
    `width:180px;height:18px;overflow:hidden;` +
    `pointer-events:none;z-index:50;` +
    `background:rgba(0,0,0,0.3);border-radius:3px;` +
    `border:1px solid rgba(184,142,74,0.12);`;
}

function setTickStyle(el: HTMLElement): void {
  el.style.cssText =
    'position:absolute;left:50%;top:0;width:1.5px;height:100%;' +
    'background:rgba(220,170,60,0.8);transform:translateX(-50%);z-index:2;' +
    'box-shadow:0 0 4px rgba(220,170,60,0.4);';
}

function buildStripCss(): string {
  return (
    `position:absolute;top:0;height:100%;` +
    `width:${TOTAL_WIDTH}px;display:flex;` +
    `align-items:center;font-family:'Courier New',monospace;font-size:10px;` +
    `color:rgba(184,142,74,0.45);white-space:nowrap;`
  );
}

function fillStrip(el: HTMLElement): void {
  for (let rep = 0; rep < 3; rep++) {
    for (const dir of DIRECTIONS) {
      const span = document.createElement('span');
      span.textContent = dir;
      span.dataset['dir'] = dir;
      const w = STRIP_WIDTH / DIRECTIONS.length;
      span.style.cssText = `display:inline-block;width:${w}px;text-align:center;`;
      el.appendChild(span);
    }
  }
}

export function updateCompass(ry: number): void {
  if (!strip) return;
  const norm = ((ry % 360) + 360) % 360;
  const offset = (norm / 360) * STRIP_WIDTH;
  const shift = -offset - STRIP_WIDTH + STRIP_WIDTH / 2;
  strip.style.transform = `translateX(${shift}px)`;
  highlightCenter(norm);
}

function highlightCenter(yaw: number): void {
  if (!strip) return;
  const idx = Math.round(yaw / DEG_PER_DIR) % DIRECTIONS.length;
  const active = DIRECTIONS[idx];
  const spans = strip.querySelectorAll('span');
  spans.forEach((s) => {
    const isActive = s.dataset['dir'] === active;
    s.style.color = isActive ? 'rgba(220,170,60,0.9)' : 'rgba(184,142,74,0.4)';
    s.style.fontWeight = isActive ? 'bold' : 'normal';
    s.style.textShadow = isActive ? '0 0 6px rgba(220,170,60,0.4)' : 'none';
  });
}
