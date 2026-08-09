/**
 * @file settingsManager.ts
 * @description Game settings store with defaults, localStorage persistence and change listeners
 * @author Tomi-Tom
 */

export interface GameSettings {
  // Video
  renderDistance: number; // 2-16, default 4
  fov: number; // 60-110, default 75
  fpsLimit: number; // 0=unlimited, 30, 60, 120, default 0
  fullscreen: boolean; // default false
  graphicsQuality: 'fast' | 'fancy'; // default 'fancy'

  // Graphics
  shadows: boolean; // default true
  particles: 'all' | 'decreased' | 'minimal'; // default 'all'
  ambientEffects: boolean; // default true
  fogDistance: 'near' | 'normal' | 'far'; // default 'normal'

  // Controls
  mouseSensitivity: number; // 20-250, default 100
  invertMouseY: boolean; // default false
  autoJump: boolean; // default false

  // Audio
  masterVolume: number; // 0-100, default 85
  musicVolume: number; // 0-100, default 50
  environmentVolume: number; // 0-100, default 80
  uiVolume: number; // 0-100, default 100

  // Gameplay
  showHud: boolean; // default true
  showCrosshair: boolean; // default true
  showCompass: boolean; // default true
  showDebugInfo: boolean; // default true
  showMinimap: boolean; // default true
  uiScale: number; // 75, 100, 125, 150, default 100
}

const STORAGE_KEY = 'tomcraft_settings';

const DEFAULTS: GameSettings = {
  renderDistance: 3,
  fov: 75,
  fpsLimit: 0,
  fullscreen: false,
  graphicsQuality: 'fancy',
  shadows: true,
  particles: 'all',
  ambientEffects: true,
  fogDistance: 'normal',
  mouseSensitivity: 100,
  invertMouseY: false,
  autoJump: false,
  masterVolume: 85,
  musicVolume: 50,
  environmentVolume: 80,
  uiVolume: 100,
  showHud: true,
  showCrosshair: true,
  showCompass: true,
  showDebugInfo: true,
  showMinimap: true,
  uiScale: 100,
};

let current: GameSettings = { ...DEFAULTS };

const listeners = new Set<() => void>();

/** Subscribe to settings changes. Returns an unsubscribe function. */
export function onSettingsChanged(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function notifyChanged(): void {
  for (const cb of listeners) {
    try {
      cb();
    } catch (e) {
      console.warn('[settings] listener threw:', e);
    }
  }
}

export function getSettings(): Readonly<GameSettings> {
  return current;
}

export function getDefaults(): Readonly<GameSettings> {
  return DEFAULTS;
}

export function updateSetting<K extends keyof GameSettings>(key: K, value: GameSettings[K]): void {
  current[key] = value;
  saveSettings();
  notifyChanged();
}

export function resetToDefaults(): void {
  current = { ...DEFAULTS };
  saveSettings();
  notifyChanged();
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<GameSettings>;
      current = { ...DEFAULTS, ...saved };
    }
  } catch {
    /* use defaults */
  }
  notifyChanged();
  return current;
}

export function saveSettings(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    /* storage full or disabled */
  }
}
