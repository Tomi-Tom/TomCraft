/**
 * @file settingsUI.ts
 * @description Settings panel controller: sliders, toggles, keybind capture, AZERTY layout detection
 * @author Tomi-Tom
 */

// ─── Settings UI controller ─────────────────────────────────────────────────
import { getSettings, updateSetting, resetToDefaults, type GameSettings } from './settingsManager';
import { setMasterVolume, setSfxVolume } from '../audio/soundSystem';

const KEYBINDS_KEY = 'tomcraft_keybinds';
const LAYOUT_KEY = 'tomcraft_layout_detected';

const SHARED = { jump: 'Space', crouch: 'ShiftLeft', attack: 'Mouse0', place: 'Mouse2' };
const QWERTY_DEFAULTS: Record<string, string> = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  ...SHARED,
};
const AZERTY_DEFAULTS: Record<string, string> = {
  forward: 'KeyZ',
  backward: 'KeyS',
  left: 'KeyQ',
  right: 'KeyD',
  ...SHARED,
};
const BIND_LABELS: [string, string][] = [
  ['Avancer', 'forward'],
  ['Reculer', 'backward'],
  ['Gauche', 'left'],
  ['Droite', 'right'],
  ['Sauter', 'jump'],
  ["S'accroupir", 'crouch'],
  ['Attaquer', 'attack'],
  ['Placer/Utiliser', 'place'],
];

let defaults = QWERTY_DEFAULTS;
let keybinds: Record<string, string> = {};
let listeningBtn: HTMLButtonElement | null = null;
let listeningAction = '';

/** Resolve key code for an action: user override → layout default. */
export function getKeyForAction(action: string): string {
  return keybinds[action] ?? defaults[action] ?? '';
}

async function detectLayout(): Promise<void> {
  const saved = localStorage.getItem(LAYOUT_KEY);
  if (saved) {
    defaults = saved === 'azerty' ? AZERTY_DEFAULTS : QWERTY_DEFAULTS;
    return;
  }
  try {
    type KB = { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } };
    const kb = (navigator as Navigator & KB).keyboard;
    if (kb) {
      const map = await kb.getLayoutMap();
      if (map.get('KeyQ') === 'a' || map.get('KeyW') === 'z') {
        defaults = AZERTY_DEFAULTS;
        localStorage.setItem(LAYOUT_KEY, 'azerty');
        return;
      }
    }
  } catch {
    /* API not available */
  }
  const isAzerty = (navigator.language?.toLowerCase() ?? '').startsWith('fr');
  defaults = isAzerty ? AZERTY_DEFAULTS : QWERTY_DEFAULTS;
  localStorage.setItem(LAYOUT_KEY, isAzerty ? 'azerty' : 'qwerty');
}

export async function initSettingsUI(): Promise<void> {
  await detectLayout();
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
  applyUiScale(s.uiScale);
  setMasterVolume(s.masterVolume / 100);
  setSfxVolume(s.environmentVolume / 100);
}
export function getKeybinds(): Readonly<Record<string, string>> {
  return keybinds;
}
function bindCategoryNav(): void {
  for (const btn of qsa<HTMLElement>('.sp-sidebar-item[data-cat]')) {
    btn.addEventListener('click', () => {
      const cat = btn.dataset['cat'];
      if (!cat) return;
      for (const item of qsa<HTMLElement>('.sp-sidebar-item'))
        item.classList.toggle('active', item === btn);
      for (const page of qsa<HTMLElement>('.sp-settings-page'))
        page.classList.toggle('active', page.id === `settings-${cat}`);
    });
  }
}

function bindRangeSliders(): void {
  for (const inp of qsa<HTMLInputElement>('input[type=range][data-key]')) {
    inp.addEventListener('input', () => {
      const key = inp.dataset['key'] as keyof GameSettings,
        val = Number(inp.value);
      setLabel(key, val);
      updateSetting(key, val as GameSettings[typeof key]);
      if (key === 'masterVolume') setMasterVolume(val / 100);
      else if (key === 'environmentVolume') setSfxVolume(val / 100);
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
  for (const btn of qsa<HTMLElement>('.sp-toggle[data-key]')) {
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
  for (const btn of qsa<HTMLElement>('.sp-toggle[data-key]')) {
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
function applyUiScale(scale: number): void {
  const v = (scale || 100) / 100;
  document.documentElement.style.setProperty('--scale', String(v));
  document.documentElement.style.setProperty('--sp-scale', String(v));
}

function bindToggleRows(): void {
  for (const row of qsa<HTMLElement>('.sp-btn-group[data-key]')) {
    for (const btn of row.querySelectorAll<HTMLElement>('.sp-btn-group-item')) {
      btn.addEventListener('click', () => {
        const key = row.dataset['key'] as keyof GameSettings;
        const raw = btn.dataset['value'] ?? '';
        const val = isNaN(Number(raw)) ? raw : Number(raw);
        updateSetting(key, val as GameSettings[typeof key]);
        if (key === 'uiScale') applyUiScale(val as number);
        for (const b of row.querySelectorAll<HTMLElement>('.sp-btn-group-item'))
          b.classList.toggle('active', b === btn);
      });
    }
  }
}
function refreshToggleRows(s: Readonly<GameSettings>): void {
  for (const row of qsa<HTMLElement>('.sp-btn-group[data-key]')) {
    const key = row.dataset['key'] as keyof GameSettings;
    const val = String(s[key]);
    for (const btn of row.querySelectorAll<HTMLElement>('.sp-btn-group-item'))
      btn.classList.toggle('active', btn.dataset['value'] === val);
  }
}
function refreshKeybindGrid(): void {
  const grid = document.getElementById('keybinds-grid');
  if (!grid) return;
  grid.innerHTML = '';
  for (const [label, action] of BIND_LABELS) {
    const row = document.createElement('div');
    row.className = 'sp-keybind-row';
    row.innerHTML = `<span class="sp-keybind-label">${label}</span><button class="sp-keybind-btn keybind-btn" data-action="${action}">${fmtKey(getKeyForAction(action))}</button>`;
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
    if (!listeningBtn || (e.target as HTMLElement).closest('.keybind-btn')) return;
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
const KEY_MAP: Record<string, string> = {
  ShiftLeft: 'L-Shift',
  Mouse0: 'Clic G',
  Mouse2: 'Clic D',
  Space: 'Espace',
};
function fmtKey(c: string): string {
  return KEY_MAP[c] ?? c.replace('Key', '').replace('Digit', '');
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
