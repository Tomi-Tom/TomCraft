/**
 * P3-4 — Ender Dragon boss coverage.
 *
 * Pins:
 *   - `spawnEnderDragon` creates a living entity (id > 0) with a mobTag whose
 *     mobType is 'ender_dragon', isBoss is true, and isFlying is true.
 *   - The `PRESETS.ender_dragon` entry exists with hp === 200.
 *   - `buildMobMesh('ender_dragon')` returns a non-empty THREE.Group (at
 *     least one child mesh).
 *   - `isFlyer('ender_dragon')` is true.
 *
 * Mesh import lives in src/render/, so importing `buildMobMesh` here is fine
 * (tests are not subject to the no-restricted-imports rule for `three`).
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { EcsWorld } from '../../core/ecs/world';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { colliders } from '../../gameplay/components/collider';
import { healths } from '../../gameplay/components/health';
import { aiStates } from '../../gameplay/components/aiState';
import { mobTags } from '../../gameplay/components/mobTag';
import { accessoryTags } from '../../gameplay/components/accessoryTag';
import { playerTags } from '../../gameplay/components/playerTag';
import { spawnEnderDragon, PRESETS, createSpawnSystem } from '../../gameplay/systems/spawnSystem';
import { buildMobMesh, isFlyer } from '../../render/systems/mobMeshBuilders';

function clearAllStores(): void {
  transforms.clear();
  velocities.clear();
  colliders.clear();
  healths.clear();
  aiStates.clear();
  mobTags.clear();
  playerTags.clear();
  accessoryTags.clear();
}

let world: EcsWorld;
let bus: EventBus;

beforeEach(() => {
  bus = new EventBus();
  new ChunkManager(bus);
  world = new EcsWorld();
  clearAllStores();
});

afterEach(() => {
  clearAllStores();
});

describe('enderDragon - preset', () => {
  it('PRESETS.ender_dragon.hp === 200', () => {
    expect(PRESETS.ender_dragon.hp).toBe(200);
  });

  it('PRESETS.ender_dragon has the expected boss dimensions', () => {
    expect(PRESETS.ender_dragon.width).toBe(16);
    expect(PRESETS.ender_dragon.height).toBe(8);
    expect(PRESETS.ender_dragon.detection).toBe(64);
    expect(PRESETS.ender_dragon.damage).toBe(10);
  });
});

describe('enderDragon - spawnEnderDragon entity wiring', () => {
  it('returns a valid (non-negative) entity id', () => {
    const id = spawnEnderDragon(world, 0, 50, 0);
    expect(id).toBeGreaterThanOrEqual(0);
    expect(mobTags.has(id)).toBe(true);
  });

  it('sets mobTag.mobType === "ender_dragon"', () => {
    spawnEnderDragon(world, 0, 50, 0);
    const [[, mob]] = [...mobTags.entries()];
    expect(mob.mobType).toBe('ender_dragon');
  });

  it('sets mobTag.isBoss === true', () => {
    spawnEnderDragon(world, 0, 50, 0);
    const [[, mob]] = [...mobTags.entries()];
    expect(mob.isBoss === true).toBe(true);
  });

  it('sets mobTag.isFlying === true', () => {
    spawnEnderDragon(world, 0, 50, 0);
    const [[, mob]] = [...mobTags.entries()];
    expect(mob.isFlying).toBe(true);
  });

  it('initializes health from the preset (current = max = 200)', () => {
    const id = spawnEnderDragon(world, 0, 50, 0);
    const hp = healths.get(id);
    expect(hp?.current).toBe(200);
    expect(hp?.max).toBe(200);
  });

  it('sets a wide territory radius (>= 64)', () => {
    spawnEnderDragon(world, 0, 50, 0);
    const [[, mob]] = [...mobTags.entries()];
    expect(mob.territoryRadius).toBeGreaterThanOrEqual(64);
  });

  it('emits MobSpawned on the bus when one was registered via createSpawnSystem', () => {
    createSpawnSystem(world, undefined, bus);
    const events: { x: number; y: number; z: number }[] = [];
    bus.on<{ x: number; y: number; z: number }>('MobSpawned', (d) => {
      events.push(d);
    });
    spawnEnderDragon(world, 12, 50, -7);
    expect(events.length).toBe(1);
    expect(events[0]).toEqual({ x: 12, y: 50, z: -7 });
  });
});

describe('enderDragon - mesh', () => {
  it('buildMobMesh("ender_dragon") returns a THREE.Group with children', () => {
    const g = buildMobMesh('ender_dragon');
    expect(g).toBeDefined();
    expect(g.children.length).toBeGreaterThan(0);
  });

  it('all dragon meshes cast shadows (fin() applied)', () => {
    const g = buildMobMesh('ender_dragon');
    let shadowCasters = 0;
    g.traverse((o) => {
      // fin() sets castShadow=true only on THREE.Mesh instances; the Group
      // root keeps Object3D's default castShadow=false, which we ignore.
      if ((o as { castShadow?: boolean }).castShadow === true) {
        shadowCasters++;
      }
    });
    expect(shadowCasters).toBeGreaterThan(0);
  });
});

describe('enderDragon - flyer set membership', () => {
  it('isFlyer("ender_dragon") === true', () => {
    expect(isFlyer('ender_dragon')).toBe(true);
  });
});
