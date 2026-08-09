/**
 * @file hud.ts
 * @description HUD update loop: position, FPS, hearts, food, XP, air, break bar and compass
 * @author Tomi-Tom
 */

// ─── HUD — position, FPS, health, chunks, day/night, break progress ─────────

import type { EcsWorld } from '../core/ecs/world';
import type { ChunkManager } from '../world/chunk/chunkManager';
import { queryEntities } from '../core/ecs/query';
import { transforms } from '../gameplay/components/transform';
import { healths } from '../gameplay/components/health';
import { playerTags } from '../gameplay/components/playerTag';
import { worldToChunk } from '../world/chunk/chunkCoord';
import { getBreakProgress, isToolEffective } from '../gameplay/systems/blockInteraction';
import { getDaylightFactor, getIsNight } from '../gameplay/systems/dayNightSystem';
import { getXpProgress, getLevel } from '../gameplay/components/experience';
import { hungers } from '../gameplay/components/hunger';
import { getAirSupply } from '../gameplay/systems/fluidEffectsSystem';
import { updateCrosshair } from './crosshairUI';
import { flashDamageVignette, updateUnderwaterOverlay } from './damageVignette';
import { triggerDamageTilt } from '../render/systems/renderSystem';
import { generateTone, playProceduralBuffer } from '../audio/audioEngine';
import { initCompass, updateCompass } from './compass';

const FPS_SAMPLES = 30;
const fpsTimes: number[] = [];
let fpsValue = 0;

const hudPos = document.getElementById('hud-pos');
const hudChunk = document.getElementById('hud-chunk');
const hudChunks = document.getElementById('hud-chunks');
const hudFps = document.getElementById('hud-fps');
const hudState = document.getElementById('hud-state');
const breakFill = document.getElementById('break-bar-fill');
const heartEls = Array.from(document.querySelectorAll('#health-bar .heart')) as HTMLElement[];
const healthBar = document.getElementById('health-bar');
const foodBar = document.getElementById('food-bar');
const xpFill = document.getElementById('xp-fill');
const xpBar = document.getElementById('xp-bar');
const xpLevelEl = document.getElementById('xp-level');
const foodEls = Array.from(document.querySelectorAll('#food-bar .food-icon')) as HTMLElement[];
const airBar = document.getElementById('air-bar');
const airEls = Array.from(document.querySelectorAll('#air-bar .air-icon')) as HTMLElement[];
const prevHeartClass: string[] = heartEls.map(() => 'heart');
let prevFood = 20;
let prevHp = -1; // -1 = uninitialized, syncs on first frame
let prevLevel = 0;
let compassReady = false;

export function setCreativeMode(creative: boolean): void {
  if (foodBar) foodBar.style.display = creative ? 'none' : '';
  if (healthBar) healthBar.style.display = creative ? 'none' : '';
  if (xpBar) xpBar.style.display = creative ? 'none' : '';
}

export function updateHud(
  ecs: EcsWorld,
  chunks: ChunkManager,
  dt: number,
  sprinting: boolean,
  crouching: boolean,
): void {
  updateFps(dt);
  updatePlayerInfo(ecs, chunks);
  updateState(sprinting, crouching);
  updateBreakBar();
  updateCrosshair(dt, sprinting, crouching);
}

function updateFps(dt: number): void {
  fpsTimes.push(dt);
  if (fpsTimes.length > FPS_SAMPLES) fpsTimes.shift();
  const avg = fpsTimes.reduce((a, b) => a + b, 0) / fpsTimes.length;
  fpsValue = avg > 0 ? Math.round(1 / avg) : 0;
  if (hudFps) hudFps.textContent = `fps ${fpsValue}`;
}

function updateHudText(tf: { x: number; y: number; z: number }, chunks: ChunkManager): void {
  if (hudPos)
    hudPos.textContent = `pos  ${tf.x.toFixed(1)}, ${tf.y.toFixed(1)}, ${tf.z.toFixed(1)}`;
  if (hudChunk) {
    const cx = worldToChunk(Math.floor(tf.x)),
      cz = worldToChunk(Math.floor(tf.z));
    hudChunk.textContent = `chunk ${cx}, ${cz}`;
  }
  if (hudChunks) hudChunks.textContent = `loaded ${chunks.size}`;
}

function updatePlayerInfo(_ecs: EcsWorld, chunks: ChunkManager): void {
  const players = queryEntities([transforms, playerTags]);
  if (players.length === 0) return;
  const tf = transforms.get(players[0]);
  if (!tf) return;
  if (!compassReady) {
    initCompass();
    compassReady = true;
  }
  updateCompass(tf.ry);
  updateHudText(tf, chunks);
  const hp = healths.get(players[0]);
  if (hp) {
    updateHealthHearts(hp.current);
    if (hp.current < prevHp) {
      flashDamageVignette();
      triggerDamageTilt();
    }
    prevHp = hp.current;
  }
  updateFoodIcons(players[0]);
  updateXpBar(players[0]);
  updateAirBubbles(players[0]);
  updateUnderwaterOverlay(tf, chunks);
}

function updateHealthHearts(hp: number): void {
  heartEls.forEach((el, i) => {
    const filled = hp - i * 2;
    const cls = filled >= 2 ? 'heart' : filled >= 1 ? 'heart half' : 'heart empty';
    const prev = prevHeartClass[i];
    if (cls !== prev) {
      const anim = cls.includes('empty') ? 'anim-damage' : 'anim-heal';
      el.className = cls + ' ' + anim;
      el.addEventListener('animationend', () => el.classList.remove(anim), { once: true });
    } else {
      el.className = cls;
    }
    prevHeartClass[i] = cls;
  });
}

function updateFoodIcons(entity: number): void {
  const hunger = hungers.get(entity);
  if (!hunger) return;
  const { food, saturation } = hunger;
  const changed = food !== prevFood;
  if (changed) prevFood = food;
  foodEls.forEach((el, i) => {
    const filled = food - i * 2;
    const base = filled >= 2 ? '' : filled >= 1 ? ' half' : ' empty';
    const sat = saturation > 0 && filled >= 1 ? ' saturated' : '';
    const shake = food <= 6 && filled >= 1 ? ' shake' : '';
    el.className = 'food-icon' + base + sat + shake;
    if (changed && filled >= 1) triggerFlash(el);
  });
}

function updateAirBubbles(entity: number): void {
  const air = getAirSupply(entity);
  const show = air < 10;
  if (airBar) airBar.style.display = show ? '' : 'none';
  airEls.forEach((el, i) => {
    const filled = air - i * 2;
    el.className = filled >= 2 ? 'air-icon' : filled >= 1 ? 'air-icon half' : 'air-icon empty';
  });
}

function triggerFlash(el: HTMLElement): void {
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 300);
}

function updateXpBar(playerEntity: number): void {
  if (!xpFill) return;
  const progress = getXpProgress(playerEntity);
  const level = getLevel(playerEntity);
  xpFill.style.width = `${Math.round(progress * 100)}%`;
  if (xpLevelEl) xpLevelEl.textContent = level > 0 ? String(level) : '';
  if (level > prevLevel && prevLevel >= 0) onLevelUp(level);
  prevLevel = level;
}

function onLevelUp(level: number): void {
  const t1 = generateTone(0.1, 600, 'triangle');
  const t2 = generateTone(0.15, 900, 'triangle');
  playProceduralBuffer(t1, 0.4, 0);
  setTimeout(() => playProceduralBuffer(t2, 0.4, 0), 100);
  if (xpBar) {
    xpBar.classList.add('level-up-glow');
    setTimeout(() => xpBar?.classList.remove('level-up-glow'), 500);
  }
  showLevelText(level);
}

function showLevelText(level: number): void {
  if (!xpBar) return;
  const el = document.createElement('div');
  el.className = 'level-up-text';
  el.textContent = `Level ${level}!`;
  xpBar.appendChild(el);
  setTimeout(() => el.remove(), 1500);
}
function updateState(sprinting: boolean, crouching: boolean): void {
  if (!hudState) return;
  if (sprinting) {
    hudState.textContent = '\u25b6\u25b6 Sprint';
    hudState.className = 'visible sprint';
  } else if (crouching) {
    hudState.textContent = '\u25bc Accroupi';
    hudState.className = 'visible crouch';
  } else {
    hudState.textContent = '';
    hudState.className = '';
  }
}
function updateBreakBar(): void {
  if (!breakFill) return;
  const progress = getBreakProgress();
  const parent = breakFill.parentElement;
  if (progress > 0.01) {
    breakFill.style.width = `${Math.round(progress * 100)}%`;
    breakFill.className = isToolEffective() ? 'effective' : 'ineffective';
    if (parent) parent.style.display = 'block';
  } else {
    breakFill.className = '';
    if (parent) parent.style.display = 'none';
  }
}

export function getDayIndicator(): { isNight: boolean; daylight: number } {
  return { isNight: getIsNight(), daylight: getDaylightFactor() };
}
