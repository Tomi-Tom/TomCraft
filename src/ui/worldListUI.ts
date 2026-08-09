/**
 * @file worldListUI.ts
 * @description World save cards with play buttons and two-step delete confirmation
 * @author Tomi-Tom
 */

import type { WorldMeta } from '../world/storage/worldStorage';

function esc(s: string): string {
  const e = document.createElement('span');
  e.textContent = s;
  return e.innerHTML;
}

function el(id: string): HTMLElement | null {
  return document.getElementById(id);
}

interface WorldListCallbacks {
  onContinue: (meta: WorldMeta) => void;
  onDeleteWorld: (id: string) => void;
  showLoading: (name: string) => void;
}

export function renderWorldList(worlds: WorldMeta[], cb: WorldListCallbacks): void {
  const c = el('world-list');
  if (!c) return;
  c.innerHTML = '';
  const has = worlds.length > 0;
  el('world-list-empty')?.classList.toggle('hidden', has);
  el('btn-delete-all-worlds')?.classList.toggle('hidden', !has);
  for (const m of worlds) appendCard(c, m, cb);
}

function appendCard(container: HTMLElement, meta: WorldMeta, cb: WorldListCallbacks): void {
  const d = new Date(meta.createdAt);
  const date = `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
  const mode = meta.gameMode === 'creative' ? 'Créatif' : 'Survie';
  const card = document.createElement('div');
  card.className = 'sp-world-card';
  card.innerHTML = `<div class="sp-world-left"><div class="sp-world-icon">🌍</div>
    <div class="sp-world-info"><div class="sp-world-name">${esc(meta.name)}</div>
    <div class="sp-world-meta">Seed : ${meta.seed} · ${date}</div>
    <div class="sp-world-mode">${mode}</div></div></div>
    <div class="sp-world-actions"><button class="sp-world-play-btn">▸ JOUER</button>
    <button class="sp-world-delete-btn" title="Supprimer">🗑</button></div>`;
  card.querySelector('.sp-world-play-btn')?.addEventListener('click', () => {
    cb.showLoading(meta.name);
    cb.onContinue(meta);
  });
  card.querySelector('.sp-world-delete-btn')?.addEventListener('click', (e) => {
    confirmDelete(e.currentTarget as HTMLElement, meta.id, cb);
  });
  container.appendChild(card);
}

function confirmDelete(btn: HTMLElement, worldId: string, cb: WorldListCallbacks): void {
  if (btn.dataset['confirm'] !== '1') {
    btn.dataset['confirm'] = '1';
    btn.textContent = '?';
    btn.style.color = '#cc4444';
    setTimeout(() => {
      btn.dataset['confirm'] = '0';
      btn.textContent = '🗑';
      btn.style.color = '';
    }, 3000);
    return;
  }
  btn.dataset['confirm'] = '0';
  cb.onDeleteWorld(worldId);
}

export function handleDeleteAll(worlds: WorldMeta[], cb: WorldListCallbacks): WorldMeta[] {
  const btn = el('btn-delete-all-worlds');
  if (!btn) return worlds;
  if (btn.dataset['confirm'] !== '1') {
    btn.dataset['confirm'] = '1';
    btn.textContent = 'CONFIRMER ?';
    setTimeout(() => {
      btn.dataset['confirm'] = '0';
      btn.textContent = 'TOUT EFFACER';
    }, 3000);
    return worlds;
  }
  btn.dataset['confirm'] = '0';
  btn.textContent = 'TOUT EFFACER';
  for (const w of worlds) cb.onDeleteWorld(w.id);
  return [];
}
