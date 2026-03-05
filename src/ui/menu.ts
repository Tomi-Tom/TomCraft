// ─── Menu state machine ───────────────────────────────────────────────────────
// States: 'main' → 'settings' → back | 'main' → 'playing' ← ESC → 'paused'

export type MenuState = 'main' | 'settings' | 'paused' | 'playing';

export interface MenuCallbacks {
  /** Called when the user starts a new game (or restarts with a new seed). */
  onPlay:   (seed: number) => void;
  /** Called when the user resumes after pausing. */
  onResume: () => void;
  /** Called when the user quits to the main menu from the pause screen. */
  onQuit:   () => void;
}

// ─── Splash texts (shown randomly on the title screen, à la Minecraft) ────────
const SPLASHES = [
  'Maintenant avec 100% de voxels !',
  'Aussi disponible sur calculatrice !',
  'Aucun arbre n\'a été abattu pour ce jeu.',
  'Creusez suffisamment et vous trouverez la vérité.',
  'Seed aléatoire, aventure garantie !',
  'Tom approuve ce message.',
  'Pas de creepers, promis.*',
  '* Promesse non contractuelle.',
  'Plus de chunks que d\'étoiles.',
  'Le bedrock ne ment jamais.',
  'Made with ♥ and Three.js',
  'Greedy meshing inside!',
];

export class Menu {
  private state: MenuState = 'main';
  private settingsOrigin: 'main' | 'paused' = 'main';

  constructor(private readonly cb: MenuCallbacks) {
    this.bind('btn-play',           () => this.handlePlay());
    this.bind('btn-main-settings',  () => { this.settingsOrigin = 'main';   this.goto('settings'); });
    this.bind('btn-settings-back',  () => this.goto(this.settingsOrigin));
    this.bind('btn-resume',         () => this.handleResume());
    this.bind('btn-pause-settings', () => { this.settingsOrigin = 'paused'; this.goto('settings'); });
    this.bind('btn-quit',           () => this.handleQuit());

    this.randomiseSplash();
    this.render();
  }

  private randomiseSplash(): void {
    const el = document.getElementById('splash');
    if (el) el.textContent = SPLASHES[Math.floor(Math.random() * SPLASHES.length)];
  }

  // ── External API ───────────────────────────────────────────────────────────

  showPause(): void  { this.goto('paused'); }
  isPlaying(): boolean { return this.state === 'playing'; }

  getSeed(): number {
    const el = document.getElementById('setting-seed') as HTMLInputElement | null;
    return parseInt(el?.value ?? '42', 10) || 42;
  }

  // ── Handlers ───────────────────────────────────────────────────────────────

  private handlePlay(): void {
    this.goto('playing');
    this.cb.onPlay(this.getSeed());
  }

  private handleResume(): void {
    this.goto('playing');
    this.cb.onResume();
  }

  private handleQuit(): void {
    this.goto('main');
    this.cb.onQuit();
  }

  // ── State machine ──────────────────────────────────────────────────────────

  private goto(next: MenuState): void {
    this.state = next;
    this.render();
  }

  private render(): void {
    const screens: Record<string, MenuState[]> = {
      'screen-main':     ['main'],
      'screen-settings': ['settings'],
      'screen-paused':   ['paused'],
      'screen-hud':      ['playing'],
    };

    for (const [id, activeStates] of Object.entries(screens)) {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('hidden', !activeStates.includes(this.state));
    }
  }

  // ── Helper ─────────────────────────────────────────────────────────────────

  private bind(id: string, fn: () => void): void {
    document.getElementById(id)?.addEventListener('click', fn);
  }
}
