import type { EventBus } from '../../core/events/eventBus';
import type { ParticleSystemState } from './particles';
import { spawnBlockBreak } from './particles';

type PosEvent = { x: number; y: number; z: number };
type PlaceEvent = PosEvent & { blockType?: number };

const FOOD_COUNT = 6;
const CRIT_COUNT = 8;
const XP_COUNT = 5;
const PLACE_COUNT = 4;

function onFoodEaten(ps: ParticleSystemState, ev: PosEvent): void {
  for (let i = 0; i < FOOD_COUNT; i++) {
    spawnBlockBreak(ps, ev.x, ev.y + 1.2, ev.z, 0.55, 0.35, 0.15);
  }
}

function onCriticalHit(ps: ParticleSystemState, ev: PosEvent): void {
  for (let i = 0; i < CRIT_COUNT; i++) {
    spawnBlockBreak(ps, ev.x, ev.y + 0.8, ev.z, 1.0, 1.0, 0.4);
  }
}

function onXpGained(ps: ParticleSystemState, ev: PosEvent): void {
  for (let i = 0; i < XP_COUNT; i++) {
    spawnBlockBreak(ps, ev.x, ev.y + 0.5, ev.z, 0.3, 1.0, 0.3);
  }
}

function onBlockPlaced(ps: ParticleSystemState, ev: PlaceEvent): void {
  const shade = 0.4 + Math.random() * 0.3;
  for (let i = 0; i < PLACE_COUNT; i++) {
    spawnBlockBreak(ps, ev.x, ev.y, ev.z, shade, shade, shade);
  }
}

export function initActionParticles(bus: EventBus, particles: ParticleSystemState): void {
  bus.on<PosEvent>('FoodEaten', (ev) => onFoodEaten(particles, ev));
  bus.on<PosEvent>('CriticalHit', (ev) => onCriticalHit(particles, ev));
  bus.on<PosEvent>('XpGained', (ev) => onXpGained(particles, ev));
  bus.on<PlaceEvent>('BlockPlaced', (ev) => onBlockPlaced(particles, ev));
}
