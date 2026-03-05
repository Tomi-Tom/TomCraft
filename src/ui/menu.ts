// ─── Menu state machine ────────────────────────────────────────────────────────
// main → create-world → playing
//      ↘ settings ↙
//              playing ← ESC → paused → main

export type MenuState = 'main' | 'quit' | 'create-world' | 'settings' | 'paused' | 'playing';

export interface MenuCallbacks {
  onPlay:   (seed: number, renderDist: number, fov: number) => void;
  onResume: () => void;
  onQuit:   () => void;
}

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

  constructor(private readonly cb: MenuCallbacks) {
    // Main menu
    this.bind('btn-play',           () => this.goto('create-world'));
    this.bind('btn-main-settings',  () => { this.settingsOrigin = 'main';   this.goto('settings'); });
    this.bind('btn-quit-game',      () => this.goto('quit'));
    this.bind('btn-back-from-quit', () => this.goto('main'));

    // Create world
    this.bind('btn-create-world',   () => this.handleCreate());
    this.bind('btn-back-main',      () => this.goto('main'));

    // Settings
    this.bind('btn-settings-back',  () => this.goto(this.settingsOrigin));

    // Pause
    this.bind('btn-resume',         () => this.handleResume());
    this.bind('btn-pause-settings', () => { this.settingsOrigin = 'paused'; this.goto('settings'); });
    this.bind('btn-quit',           () => this.handleQuit());

    this.bindScaleButtons();
    this.randomiseSplash();
    this.render();
  }

  // ── External API ──────────────────────────────────────────────────────────────

  showPause(): void    { this.goto('paused'); }
  isPlaying(): boolean { return this.state === 'playing'; }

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

  private handleCreate(): void {
    this.goto('playing');
    const s = this.getSettings();
    this.cb.onPlay(s.seed, s.renderDist, s.fov);
  }

  private handleResume(): void {
    this.goto('playing');
    this.cb.onResume();
  }

  private handleQuit(): void {
    this.goto('main');
    this.cb.onQuit();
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
      'screen-create-world': ['create-world'],
      'screen-settings':     ['settings'],
      'screen-paused':       ['paused'],
      'screen-hud':          ['playing'],
    };

    for (const [id, activeStates] of Object.entries(screens)) {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('hidden', !activeStates.includes(this.state));
    }

    // Show panorama only on menu screens, not during gameplay
    const panorama = document.getElementById('panorama');
    const hidePanorama = this.state === 'playing' || this.state === 'paused';
    if (panorama) panorama.style.display = hidePanorama ? 'none' : '';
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
