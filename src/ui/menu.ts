/**
 * @file menu.ts
 * @description Menu state machine wiring main, world select, settings, loading and pause screens
 * @author Tomi-Tom
 */

import type { WorldMeta } from '../world/storage/worldStorage';
import { randomSplash } from './splashText';
import { renderWorldList, handleDeleteAll } from './worldListUI';
import {
  setLoadingProgress,
  startTips,
  stopTips,
  createTipState,
  type TipState,
} from './menuLoading';

export type MenuState =
  | 'main'
  | 'quit'
  | 'world-select'
  | 'create-world'
  | 'settings'
  | 'paused'
  | 'loading'
  | 'playing'
  | 'multiplayer';
export type GameMode = 'survival' | 'creative';
export interface MenuCallbacks {
  onPlay: (seed: number, name: string, mode: GameMode) => void;
  onContinue: (meta: WorldMeta) => void;
  onDeleteWorld: (worldId: string) => void;
  onResume: () => void;
  onQuit: () => void;
  onMultiplayer?: () => void;
}

function el(id: string): HTMLElement | null {
  return document.getElementById(id);
}

export class Menu {
  private state: MenuState = 'main';
  private settingsOrigin: 'main' | 'paused' = 'main';
  private worlds: WorldMeta[] = [];
  private tipState: TipState = createTipState();
  onLoadingComplete: (() => void) | null = null;

  constructor(private readonly cb: MenuCallbacks) {
    this.wireNavButtons();
    this.wirePauseButtons();
    this.bindModeButtons();
    this.render();
  }

  private wireNavButtons(): void {
    this.bind('btn-play', () => this.goto(this.worlds.length ? 'world-select' : 'create-world'));
    this.bind('btn-multiplayer', () => {
      this.goto('multiplayer');
      this.cb.onMultiplayer?.();
    });
    this.bind('btn-main-settings', () => {
      this.settingsOrigin = 'main';
      this.goto('settings');
    });
    this.bind('btn-quit-game', () => this.goto('quit'));
    this.bind('btn-back-from-quit', () => this.goto('main'));
    this.bind('btn-new-world', () => this.goto('create-world'));
    this.bind('btn-back-from-select', () => this.goto('main'));
    this.bind('btn-create-world', () => this.handleCreate());
    this.bind('btn-back-main', () => this.goto(this.worlds.length ? 'world-select' : 'main'));
    this.bind('btn-settings-back', () => this.goto(this.settingsOrigin));
    this.bind('btn-delete-all-worlds', () => this.handleDeleteAll());
  }

  private wirePauseButtons(): void {
    this.bind('btn-resume', () => {
      this.goto('playing');
      this.cb.onResume();
    });
    this.bind('btn-pause-settings', () => {
      this.settingsOrigin = 'paused';
      this.goto('settings');
    });
    this.bind('btn-quit', () => {
      this.goto('main');
      this.cb.onQuit();
    });
  }

  showPause(): void {
    this.goto('paused');
  }
  showMain(): void {
    this.goto('main');
  }
  isPlaying(): boolean {
    return this.state === 'playing';
  }
  isLoading(): boolean {
    return this.state === 'loading';
  }
  getActiveWorldMeta(): WorldMeta | null {
    return this.worlds[0] ?? null;
  }

  showLoading(name: string): void {
    const e = el('loading-world-name');
    if (e) e.textContent = name;
    setLoadingProgress(0, 1);
    this.goto('loading');
    startTips(this.tipState);
  }

  setLoadingProgress(cur: number, total: number): void {
    setLoadingProgress(cur, total);
  }

  startPlaying(): void {
    stopTips(this.tipState);
    setLoadingProgress(1, 1);
    setTimeout(() => {
      this.goto('playing');
      this.onLoadingComplete?.();
    }, 350);
  }

  setWorldInfo(list: WorldMeta[]): void {
    this.worlds = list.sort((a, b) => b.lastPlayed - a.lastPlayed);
    this.renderWorldListUI();
  }
  private worldListCb(): {
    onContinue: (m: WorldMeta) => void;
    onDeleteWorld: (id: string) => void;
    showLoading: (n: string) => void;
  } {
    return {
      onContinue: (m) => {
        this.showLoading(m.name);
        this.cb.onContinue(m);
      },
      onDeleteWorld: (id) => this.cb.onDeleteWorld(id),
      showLoading: (n) => this.showLoading(n),
    };
  }
  private renderWorldListUI(): void {
    renderWorldList(this.worlds, this.worldListCb());
  }
  private handleDeleteAll(): void {
    this.worlds = handleDeleteAll(this.worlds, this.worldListCb());
    this.goto('main');
  }

  private getSeed(): number {
    const r = (el('setting-seed') as HTMLInputElement | null)?.value?.trim();
    const rand = (): number => Math.floor(Math.random() * 2_147_483_647);
    if (!r) return rand();
    const n = parseInt(r, 10);
    return Number.isFinite(n) ? n : rand();
  }

  private getWorldName(): string {
    return (el('setting-world-name') as HTMLInputElement | null)?.value?.trim() || 'Mon monde';
  }
  private getGameMode(): GameMode {
    return document.querySelector('.sp-mode-btn.active')?.getAttribute('data-mode') === 'creative'
      ? 'creative'
      : 'survival';
  }

  private handleCreate(): void {
    const name = this.getWorldName();
    this.showLoading(name);
    this.cb.onPlay(this.getSeed(), name, this.getGameMode());
  }

  private goto(next: MenuState): void {
    this.state = next;
    if (next === 'world-select') this.renderWorldListUI();
    this.render();
  }

  private render(): void {
    const S = this.state;
    const screens: [string, MenuState][] = [
      ['screen-main', 'main'],
      ['screen-quit', 'quit'],
      ['screen-world-select', 'world-select'],
      ['screen-create-world', 'create-world'],
      ['screen-settings', 'settings'],
      ['screen-loading', 'loading'],
      ['screen-paused', 'paused'],
      ['screen-hud', 'playing'],
      ['screen-multiplayer', 'multiplayer'],
    ];
    for (const [id, s] of screens) el(id)?.classList.toggle('hidden', S !== s);
    if (S === 'main') randomSplash();
    if (S === 'paused') {
      const e = el('pause-world-name');
      if (e) e.textContent = this.worlds[0]?.name ?? '';
    }
  }

  private bindModeButtons(): void {
    for (const btn of document.querySelectorAll<HTMLElement>('.sp-mode-btn'))
      btn.addEventListener('click', () => {
        for (const b of document.querySelectorAll('.sp-mode-btn')) b.classList.remove('active');
        btn.classList.add('active');
      });
  }

  private bind(id: string, fn: () => void): void {
    el(id)?.addEventListener('click', fn);
  }
}
