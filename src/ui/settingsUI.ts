// ─── Settings UI controller ─────────────────────────────────────────────────
import { getSettings, updateSetting, resetToDefaults, type GameSettings } from './settingsManager';

const KEYBINDS_KEY = 'tomcraft_keybinds';
const DEFAULT_BINDS: [string, string, string][] = [
  ['Avancer', 'forward', 'KeyW'],
  ['Reculer', 'backward', 'KeyS'],
  ['Gauche', 'left', 'KeyA'],
  ['Droite', 'right', 'KeyD'],
  ['Sauter', 'jump', 'Space'],
  ["S'accroupir", 'crouch', 'ShiftLeft'],
  ['Attaquer', 'attack', 'Mouse0'],
  ['Placer/Utiliser', 'place', 'Mouse2'],
];
let keybinds: Record<string, string> = {};
let listeningBtn: HTMLButtonElement | null = null;
let listeningAction = '';

export function initSettingsUI(): void {
  keybinds = loadKeybinds();
  bindCategoryNav();
  bindRangeSliders();
  bindToggleButtons();
  bindToggleRows();
  bindKeybindListener();
  document.getElementById('btn-reset-settings')?.addEventListener('click', () => {
    resetToDefaults();
    keybinds = {};
    saveKeybinds();
    refreshSettingsWidgets();
  });
  refreshSettingsWidgets();
}

export function refreshSettingsWidgets(): void {
  const s = getSettings();
  refreshRanges(s);
  refreshToggles(s);
  refreshToggleRows(s);
  refreshKeybindGrid();
}

export function getKeybinds(): Readonly<Record<string, string>> {
  return keybinds;
}

function bindCategoryNav(): void {
  for (const btn of qsa<HTMLElement>('.settings-cat-btn[data-cat]')) {
    btn.addEventListener('click', () => {
      const cat = btn.dataset['cat'];
      if (cat) {
        hide('settings-hub');
        show(`settings-${cat}`);
      }
    });
  }
  for (const btn of qsa<HTMLElement>('.settings-back-btn')) {
    btn.addEventListener('click', () => {
      for (const p of qsa<HTMLElement>('.settings-page')) p.classList.add('hidden');
      show('settings-hub');
    });
  }
}

function bindRangeSliders(): void {
  for (const inp of qsa<HTMLInputElement>('input[type=range][data-key]')) {
    inp.addEventListener('input', () => {
      const key = inp.dataset['key'] as keyof GameSettings;
      const val = Number(inp.value);
      setLabel(key, val);
      updateSetting(key, val as GameSettings[typeof key]);
    });
  }
}

function refreshRanges(s: Readonly<GameSettings>): void {
  for (const inp of qsa<HTMLInputElement>('input[type=range][data-key]')) {
    const key = inp.dataset['key'] as keyof GameSettings;
    inp.value = String(s[key]);
    setLabel(key, s[key] as number);
  }
}

function setLabel(key: string, val: number): void {
  const l = document.getElementById(`s-${key}-val`);
  if (l) l.textContent = String(val);
}

function bindToggleButtons(): void {
  for (const btn of qsa<HTMLElement>('.mc-btn-toggle[data-key]')) {
    btn.addEventListener('click', () => {
      const key = btn.dataset['key'] as keyof GameSettings;
      if (key === 'fullscreen') {
        toggleFullscreen();
        return;
      }
      const next = !getSettings()[key];
      updateSetting(key, next as GameSettings[typeof key]);
      setToggle(btn, next as boolean);
    });
  }
}

function refreshToggles(s: Readonly<GameSettings>): void {
  for (const btn of qsa<HTMLElement>('.mc-btn-toggle[data-key]')) {
    const key = btn.dataset['key'] as keyof GameSettings;
    setToggle(btn, key === 'fullscreen' ? !!document.fullscreenElement : (s[key] as boolean));
  }
}

function setToggle(btn: HTMLElement, val: boolean): void {
  const sp = btn.querySelector('.toggle-state');
  if (sp) sp.textContent = val ? 'Oui' : 'Non';
}

function toggleFullscreen(): void {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
  else document.exitFullscreen().catch(() => {});
  updateSetting('fullscreen', !document.fullscreenElement);
}

function bindToggleRows(): void {
  for (const row of qsa<HTMLElement>('.mc-toggle-row[data-key]')) {
    for (const btn of row.querySelectorAll<HTMLElement>('.mc-toggle-btn')) {
      btn.addEventListener('click', () => {
        const key = row.dataset['key'] as keyof GameSettings;
        const raw = btn.dataset['value'] ?? '';
        const val = isNaN(Number(raw)) ? raw : Number(raw);
        updateSetting(key, val as GameSettings[typeof key]);
        for (const b of row.querySelectorAll<HTMLElement>('.mc-toggle-btn'))
          b.classList.toggle('active', b === btn);
      });
    }
  }
}

function refreshToggleRows(s: Readonly<GameSettings>): void {
  for (const row of qsa<HTMLElement>('.mc-toggle-row[data-key]')) {
    const key = row.dataset['key'] as keyof GameSettings;
    const val = String(s[key]);
    for (const btn of row.querySelectorAll<HTMLElement>('.mc-toggle-btn'))
      btn.classList.toggle('active', btn.dataset['value'] === val);
  }
}

function refreshKeybindGrid(): void {
  const grid = document.getElementById('keybinds-grid');
  if (!grid) return;
  grid.innerHTML = '';
  for (const [label, action, def] of DEFAULT_BINDS) {
    const key = keybinds[action] ?? def;
    const row = document.createElement('div');
    row.className = 'mc-field keybind-row';
    row.innerHTML =
      `<span>${label}</span>` +
      `<button class="mc-btn keybind-btn" data-action="${action}">${fmtKey(key)}</button>`;
    grid.appendChild(row);
  }
  for (const btn of grid.querySelectorAll<HTMLButtonElement>('.keybind-btn'))
    btn.addEventListener('click', () => startListening(btn));
}

function startListening(btn: HTMLButtonElement): void {
  if (listeningBtn) listeningBtn.classList.remove('listening');
  listeningBtn = btn;
  listeningAction = btn.dataset['action'] ?? '';
  btn.classList.add('listening');
  btn.textContent = '...';
}

function bindKeybindListener(): void {
  document.addEventListener('keydown', (e) => {
    if (!listeningBtn) return;
    e.preventDefault();
    assignKey(e.code);
  });
  document.addEventListener('mousedown', (e) => {
    if (!listeningBtn) return;
    if ((e.target as HTMLElement).closest('.keybind-btn')) return;
    assignKey(`Mouse${e.button}`);
  });
}

function assignKey(code: string): void {
  if (!listeningBtn) return;
  keybinds[listeningAction] = code;
  listeningBtn.textContent = fmtKey(code);
  listeningBtn.classList.remove('listening');
  listeningBtn = null;
  saveKeybinds();
}

function fmtKey(code: string): string {
  return code
    .replace('Key', '')
    .replace('Digit', '')
    .replace('ShiftLeft', 'L-Shift')
    .replace('Mouse0', 'Clic G')
    .replace('Mouse2', 'Clic D')
    .replace('Space', 'Espace');
}

function loadKeybinds(): Record<string, string> {
  try {
    const r = localStorage.getItem(KEYBINDS_KEY);
    return r ? JSON.parse(r) : {};
  } catch {
    return {};
  }
}

function saveKeybinds(): void {
  try {
    localStorage.setItem(KEYBINDS_KEY, JSON.stringify(keybinds));
  } catch {
    /* */
  }
}

function qsa<T extends Element>(sel: string): NodeListOf<T> {
  return document.querySelectorAll<T>(sel);
}
function show(id: string): void {
  document.getElementById(id)?.classList.remove('hidden');
}
function hide(id: string): void {
  document.getElementById(id)?.classList.add('hidden');
}
