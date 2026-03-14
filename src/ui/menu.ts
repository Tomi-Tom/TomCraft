// ─── Menu state machine ──────────────────────────────────────────────────────
import type { WorldMeta } from '../world/storage/worldStorage';

export type MenuState =
  | 'main' | 'quit' | 'world-select' | 'create-world'
  | 'settings' | 'paused' | 'loading' | 'playing';

export interface MenuCallbacks {
  onPlay: (seed: number, name: string) => void;
  onContinue: (seed: number) => void;
  onDeleteWorld: () => void;
  onResume: () => void;
  onQuit: () => void;
}

const TIPS = [
  'G\u00e9n\u00e9ration du terrain en cours...',
  'Astuce : maintenez Shift pour ne pas tomber.',
  'Astuce : clic droit sur un \u00e9tabli pour crafter en 3\u00d73.',
  'Astuce : double-tapez Ctrl pour sprinter.',
  'Conseil : craftez des outils en pierre d\u00e8s que possible.',
];

const SPLASHES = [
  'Maintenant avec 100% de voxels !',
  'Seed al\u00e9atoire, aventure garantie !',
  'Made with \u2665 and Three.js',
  'Greedy meshing inside!',
  '100% voxels, 0% polygones ronds.',
];

export class Menu {
  private state: MenuState = 'main';
  private settingsOrigin: 'main' | 'paused' = 'main';
  private worldMeta: WorldMeta | null = null;
  private tipTimer: ReturnType<typeof setInterval> | null = null;
  private tipIdx = 0;
  onLoadingComplete: (() => void) | null = null;

  constructor(private readonly cb: MenuCallbacks) {
    this.bind('btn-play', () => this.goto(this.worldMeta ? 'world-select' : 'create-world'));
    this.bind('btn-main-settings', () => { this.settingsOrigin = 'main'; this.goto('settings'); });
    this.bind('btn-quit-game', () => this.goto('quit'));
    this.bind('btn-back-from-quit', () => this.goto('main'));
    this.bind('btn-continue-world', () => this.handleContinue());
    this.bind('btn-new-world', () => this.goto('create-world'));
    this.bind('btn-delete-world', () => this.handleDelete());
    this.bind('btn-back-from-select', () => this.goto('main'));
    this.bind('btn-create-world', () => this.handleCreate());
    this.bind('btn-back-main', () => this.goto(this.worldMeta ? 'world-select' : 'main'));
    this.bind('btn-settings-back', () => this.goto(this.settingsOrigin));
    this.bind('btn-resume', () => { this.goto('playing'); this.cb.onResume(); });
    this.bind('btn-pause-settings', () => { this.settingsOrigin = 'paused'; this.goto('settings'); });
    this.bind('btn-quit', () => { this.goto('main'); this.cb.onQuit(); });
    this.bindRanges();
    this.randomSplash();
    this.render();
  }

  showPause(): void { this.goto('paused'); }
  isPlaying(): boolean { return this.state === 'playing'; }
  isLoading(): boolean { return this.state === 'loading'; }

  showLoading(name: string): void {
    const el = document.getElementById('loading-world-name');
    if (el) el.textContent = name;
    this.setLoadingProgress(0, 1);
    this.goto('loading');
    this.startTips();
  }

  setLoadingProgress(cur: number, total: number): void {
    const fill = document.getElementById('loading-bar-fill');
    if (fill) fill.style.width = `${Math.round((cur / total) * 100)}%`;
  }

  startPlaying(): void {
    this.stopTips();
    this.setLoadingProgress(1, 1);
    setTimeout(() => { this.goto('playing'); this.onLoadingComplete?.(); }, 350);
  }

  setWorldInfo(meta: WorldMeta | null): void {
    this.worldMeta = meta;
    if (!meta) return;
    const n = document.getElementById('world-select-name');
    const m = document.getElementById('world-select-meta');
    if (n) n.textContent = meta.name;
    if (m) {
      const d = new Date(meta.createdAt);
      m.textContent = `Seed : ${meta.seed} \u00b7 ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
    }
  }

  getFov(): number { return this.rangeVal('setting-fov', 75); }
  getSensitivity(): number { return this.rangeVal('setting-sens', 100); }
  getRenderDist(): number { return this.rangeVal('setting-dist', 4); }

  private rangeVal(id: string, def: number): number {
    const el = document.getElementById(id) as HTMLInputElement | null;
    return parseInt(el?.value ?? String(def), 10) || def;
  }

  private getSeed(): number {
    const el = document.getElementById('setting-seed') as HTMLInputElement | null;
    const r = el?.value?.trim();
    if (!r) return Math.floor(Math.random() * 2_147_483_647);
    const n = parseInt(r, 10);
    return Number.isFinite(n) ? n : Math.floor(Math.random() * 2_147_483_647);
  }

  private getWorldName(): string {
    const el = document.getElementById('setting-world-name') as HTMLInputElement | null;
    return el?.value?.trim() || 'Mon monde';
  }

  private handleContinue(): void {
    this.showLoading(this.worldMeta?.name ?? 'Mon monde');
    this.cb.onContinue(this.worldMeta!.seed);
  }

  private handleCreate(): void {
    const name = this.getWorldName();
    this.showLoading(name);
    this.cb.onPlay(this.getSeed(), name);
  }

  private handleDelete(): void {
    const btn = document.getElementById('btn-delete-world');
    if (!btn) return;
    if (btn.dataset['confirm'] !== '1') {
      btn.dataset['confirm'] = '1';
      btn.textContent = 'Confirmer ?';
      setTimeout(() => { if (btn.dataset['confirm'] === '1') { btn.dataset['confirm'] = '0'; btn.textContent = 'Effacer ce monde'; } }, 3000);
      return;
    }
    btn.dataset['confirm'] = '0'; btn.textContent = 'Effacer ce monde';
    this.worldMeta = null; this.cb.onDeleteWorld(); this.goto('create-world');
  }

  private startTips(): void {
    this.stopTips();
    this.tipIdx = Math.floor(Math.random() * TIPS.length);
    this.setTip(TIPS[this.tipIdx]);
    this.tipTimer = setInterval(() => { this.tipIdx = (this.tipIdx + 1) % TIPS.length; this.setTip(TIPS[this.tipIdx]); }, 3000);
  }

  private stopTips(): void { if (this.tipTimer !== null) { clearInterval(this.tipTimer); this.tipTimer = null; } }

  private setTip(text: string): void {
    const el = document.getElementById('loading-tip');
    if (!el) return;
    el.style.opacity = '0';
    setTimeout(() => { el.textContent = text; el.style.opacity = '1'; }, 230);
  }

  private goto(next: MenuState): void { this.state = next; this.render(); }

  private render(): void {
    const map: Record<string, MenuState[]> = {
      'screen-main': ['main'], 'screen-quit': ['quit'], 'screen-world-select': ['world-select'],
      'screen-create-world': ['create-world'], 'screen-settings': ['settings'],
      'screen-loading': ['loading'], 'screen-paused': ['paused'], 'screen-hud': ['playing'],
    };
    for (const [id, states] of Object.entries(map)) {
      document.getElementById(id)?.classList.toggle('hidden', !states.includes(this.state));
    }
    // CSS panorama is replaced by 3D panorama; no longer toggled here
    if (this.state === 'paused') {
      const el = document.getElementById('pause-world-name');
      if (el) el.textContent = this.worldMeta?.name ?? '';
    }
  }

  private randomSplash(): void {
    const el = document.getElementById('splash');
    if (el) el.textContent = SPLASHES[Math.floor(Math.random() * SPLASHES.length)];
  }

  private bind(id: string, fn: () => void): void { document.getElementById(id)?.addEventListener('click', fn); }

  private bindRanges(): void {
    for (const [inp, lbl] of [['setting-dist', 'setting-dist-label'], ['setting-fov', 'setting-fov-label'], ['setting-sens', 'setting-sens-label']]) {
      const i = document.getElementById(inp) as HTMLInputElement | null;
      const l = document.getElementById(lbl);
      if (i && l) i.addEventListener('input', () => { l.textContent = i.value; });
    }
  }
}
