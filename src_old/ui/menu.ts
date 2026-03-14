// ─── Menu state machine ────────────────────────────────────────────────────────
// main → (world-select | create-world) → loading → playing
//              playing ← ESC → paused → main

import type { WorldMeta } from '../engine/storage';

export type MenuState = 'main' | 'quit' | 'world-select' | 'create-world' | 'settings' | 'paused' | 'loading' | 'playing';

export interface MenuCallbacks {
  onPlay:        (seed: number, name: string, renderDist: number, fov: number) => void;
  onContinue:    (seed: number, renderDist: number, fov: number) => void;
  onDeleteWorld: () => void;
  onResume:      () => void;
  onQuit:        () => void;
}

// ─── Loading tips ──────────────────────────────────────────────────────────────
const LOADING_TIPS = [
  'Génération du terrain en cours...',
  'Astuce : maintenez Shift pour ne pas tomber des blocs.',
  'Astuce : faites un clic droit sur un établi pour crafter en 3×3.',
  'Astuce : appuyez sur Q pour jeter un objet.',
  'Astuce : double-tapez Ctrl pour sprinter.',
  'Astuce : utilisez une pioche sur la pierre, une hache sur le bois.',
  'Les arbres ne se régénèrent pas... pour l\'instant.',
  'Conseil : variez vos seeds pour explorer de nouveaux terrains.',
  'Génération des structures souterraines...',
  'Conseil : craftez des outils en pierre dès que possible.',
];

export interface GameSettings {
  seed:        number;
  renderDist:  number;
  fov:         number;
  sensitivity: number;
  uiScale:     number;
}

// ─── Splash texts ──────────────────────────────────────────────────────────────
const SPLASHES = [
  'Maintenant avec 100% de voxels !',
  'Aussi disponible sur calculatrice !',
  "Aucun arbre n'a été abattu pour ce jeu.",
  'Creusez suffisamment et vous trouverez la vérité.',
  'Seed aléatoire, aventure garantie !',
  'Tom approuve ce message.',
  'Pas de creepers, promis.*',
  '* Promesse non contractuelle.',
  'Plus de chunks que d\'étoiles.',
  'Le bedrock ne ment jamais.',
  'Made with ♥ and Three.js',
  'Greedy meshing inside!',
  'FOV élevé = aventurier confirmé.',
  '100% voxels, 0% polygones ronds.',
  'Le sol, c\'est pour les gens normaux.',
];

export class Menu {
  private state: MenuState = 'main';
  private settingsOrigin: 'main' | 'paused' = 'main';
  private currentScale = 100;
  private worldMeta: WorldMeta | null = null;
  private tipTimer: ReturnType<typeof setInterval> | null = null;
  private tipIdx = 0;

  /** Called by main.ts once the world is loaded and the game is ready to start. */
  onLoadingComplete: (() => void) | null = null;

  constructor(private readonly cb: MenuCallbacks) {
    // Main menu
    this.bind('btn-play',             () => this.handlePlayClick());
    this.bind('btn-main-settings',    () => { this.settingsOrigin = 'main'; this.goto('settings'); });
    this.bind('btn-quit-game',        () => this.goto('quit'));
    this.bind('btn-back-from-quit',   () => this.goto('main'));

    // World select
    this.bind('btn-continue-world',   () => this.handleContinue());
    this.bind('btn-new-world',        () => this.goto('create-world'));
    this.bind('btn-delete-world',     () => this.handleDelete());
    this.bind('btn-back-from-select', () => this.goto('main'));

    // Create world
    this.bind('btn-create-world',     () => this.handleCreate());
    this.bind('btn-back-main',        () => this.gotoBack());

    // Settings
    this.bind('btn-settings-back',    () => this.goto(this.settingsOrigin));

    // Pause
    this.bind('btn-resume',           () => this.handleResume());
    this.bind('btn-pause-settings',   () => { this.settingsOrigin = 'paused'; this.goto('settings'); });
    this.bind('btn-quit',             () => this.handleQuit());

    this.bindScaleButtons();
    this.randomiseSplash();
    this.render();
  }

  // ── External API ──────────────────────────────────────────────────────────────

  showPause(): void    { this.goto('paused'); }
  isPlaying(): boolean { return this.state === 'playing'; }
  isLoading(): boolean { return this.state === 'loading'; }

  showLoading(worldName: string): void {
    const nameEl = document.getElementById('loading-world-name');
    if (nameEl) nameEl.textContent = worldName;
    this.setLoadingProgress(0, 1);
    this.goto('loading');
    this.startTipRotation();
  }

  setLoadingProgress(current: number, total: number): void {
    const fill = document.getElementById('loading-bar-fill') as HTMLElement | null;
    if (fill) fill.style.width = `${Math.round((current / total) * 100)}%`;
  }

  startPlaying(): void {
    this.stopTipRotation();
    this.setLoadingProgress(1, 1);
    setTimeout(() => {
      this.goto('playing');
      this.onLoadingComplete?.();
    }, 350);
  }

  private startTipRotation(): void {
    this.stopTipRotation();
    this.tipIdx = Math.floor(Math.random() * LOADING_TIPS.length);
    this.setTip(LOADING_TIPS[this.tipIdx]);
    this.tipTimer = setInterval(() => {
      this.tipIdx = (this.tipIdx + 1) % LOADING_TIPS.length;
      this.setTip(LOADING_TIPS[this.tipIdx]);
    }, 3000);
  }

  private stopTipRotation(): void {
    if (this.tipTimer !== null) { clearInterval(this.tipTimer); this.tipTimer = null; }
  }

  private setTip(text: string): void {
    const el = document.getElementById('loading-tip');
    if (!el) return;
    el.style.opacity = '0';
    setTimeout(() => { el.textContent = text; el.style.opacity = '1'; }, 230);
  }

  /** Called by main.ts after boot once world metadata is loaded from IDB. */
  setWorldInfo(meta: WorldMeta | null): void {
    this.worldMeta = meta;
    if (meta) this.updateWorldSelectUI(meta);
  }

  getSettings(): GameSettings {
    return {
      seed:        this.getSeed(),
      renderDist:  this.getRenderDist(),
      fov:         this.getFov(),
      sensitivity: this.getSensitivity(),
      uiScale:     this.currentScale,
    };
  }

  getSeed(): number {
    const el  = document.getElementById('setting-seed') as HTMLInputElement | null;
    const raw = el?.value?.trim();
    if (!raw) return Math.floor(Math.random() * 2_147_483_647);
    const n = parseInt(raw, 10);
    return Number.isFinite(n) ? n : Math.floor(Math.random() * 2_147_483_647);
  }

  getWorldName(): string {
    const el = document.getElementById('setting-world-name') as HTMLInputElement | null;
    return el?.value?.trim() || 'Mon monde';
  }

  getRenderDist(): number {
    const el = document.getElementById('setting-dist') as HTMLInputElement | null;
    return parseInt(el?.value ?? '4', 10) || 4;
  }

  getFov(): number {
    const el = document.getElementById('setting-fov') as HTMLInputElement | null;
    return parseInt(el?.value ?? '75', 10) || 75;
  }

  getSensitivity(): number {
    const el = document.getElementById('setting-sens') as HTMLInputElement | null;
    return parseInt(el?.value ?? '100', 10) || 100;
  }

  // ── Handlers ─────────────────────────────────────────────────────────────────

  private handlePlayClick(): void {
    this.goto(this.worldMeta ? 'world-select' : 'create-world');
  }

  private handleContinue(): void {
    const s = this.getSettings();
    this.showLoading(this.worldMeta?.name ?? 'Mon monde');
    this.cb.onContinue(this.worldMeta!.seed, s.renderDist, s.fov);
  }

  private handleDelete(): void {
    const btn = document.getElementById('btn-delete-world');
    if (!btn) return;

    if (btn.dataset['confirm'] !== '1') {
      btn.dataset['confirm'] = '1';
      btn.textContent = 'Confirmer la suppression ?';
      setTimeout(() => {
        if (btn.dataset['confirm'] === '1') {
          btn.dataset['confirm'] = '0';
          btn.textContent = 'Effacer ce monde';
        }
      }, 3000);
      return;
    }

    btn.dataset['confirm'] = '0';
    btn.textContent = 'Effacer ce monde';
    this.worldMeta = null;
    this.cb.onDeleteWorld();
    this.goto('create-world');
  }

  private handleCreate(): void {
    const s = this.getSettings();
    const name = this.getWorldName();
    this.showLoading(name);
    this.cb.onPlay(s.seed, name, s.renderDist, s.fov);
  }

  private handleResume(): void {
    this.goto('playing');
    this.cb.onResume();
  }

  private handleQuit(): void {
    this.goto('main');
    this.cb.onQuit();
  }

  /** Back from create-world: go to world-select if a world exists, else main. */
  private gotoBack(): void {
    this.goto(this.worldMeta ? 'world-select' : 'main');
  }

  // ── World select UI ───────────────────────────────────────────────────────────

  private updateWorldSelectUI(meta: WorldMeta): void {
    const nameEl = document.getElementById('world-select-name');
    const metaEl = document.getElementById('world-select-meta');
    if (nameEl) nameEl.textContent = meta.name;
    if (metaEl) {
      const d    = new Date(meta.created);
      const date = `${d.getDate().toString().padStart(2,'0')}/${(d.getMonth()+1).toString().padStart(2,'0')}/${d.getFullYear()}`;
      metaEl.textContent = `Seed : ${meta.seed} · Créé le ${date}`;
    }
  }

  // ── UI Scale ──────────────────────────────────────────────────────────────────

  private bindScaleButtons(): void {
    document.querySelectorAll<HTMLButtonElement>('.mc-scale-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const scale = parseInt(btn.dataset['scale'] ?? '100', 10);
        this.applyUIScale(scale);
        document.querySelectorAll('.mc-scale-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
  }

  private applyUIScale(scale: number): void {
    this.currentScale = scale;
    document.documentElement.style.setProperty('--scale', (scale / 100).toString());
  }

  // ── State machine ─────────────────────────────────────────────────────────────

  private goto(next: MenuState): void {
    this.state = next;
    this.render();
  }

  private render(): void {
    const screens: Record<string, MenuState[]> = {
      'screen-main':         ['main'],
      'screen-quit':         ['quit'],
      'screen-world-select': ['world-select'],
      'screen-create-world': ['create-world'],
      'screen-settings':     ['settings'],
      'screen-loading':      ['loading'],
      'screen-paused':       ['paused'],
      'screen-hud':          ['playing'],
    };

    for (const [id, activeStates] of Object.entries(screens)) {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('hidden', !activeStates.includes(this.state));
    }

    const panorama = document.getElementById('panorama');
    const hidePanorama = this.state === 'playing' || this.state === 'paused' || this.state === 'loading';
    if (panorama) panorama.style.display = hidePanorama ? 'none' : '';

    // Show world name on pause screen
    if (this.state === 'paused') {
      const el = document.getElementById('pause-world-name');
      if (el) el.textContent = this.worldMeta?.name ?? '';
    }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────────

  private randomiseSplash(): void {
    const el = document.getElementById('splash');
    if (el) el.textContent = SPLASHES[Math.floor(Math.random() * SPLASHES.length)];
  }

  private bind(id: string, fn: () => void): void {
    document.getElementById(id)?.addEventListener('click', fn);
  }
}
