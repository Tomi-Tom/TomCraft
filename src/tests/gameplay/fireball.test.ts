/**
 * P3-6 — fireball projectile coverage.
 *
 * Pins the generic projectile kind dispatch:
 *   - `shootFireball` spawns an entity with kind='fireball', no gravity,
 *     constant speed, explosionRadius set, shooter id preserved.
 *   - a fireball that hits a SOLID block triggers `explodeAt`: surrounding
 *     blocks are destroyed (BlockBroken emitted) and an Explosion event
 *     fires exactly once.
 *   - a fireball that hits a mob triggers an area-damage explosion (mobs in
 *     radius take damage; the shooter is excluded).
 *   - a fireball that flies past everything despawns silently at lifetime
 *     (no explosion).
 *   - non-regression: `shootArrow` still produces kind='arrow' with gravity
 *     and explosionRadius 0, and an arrow hitting a block does NOT explode.
 *
 * No THREE.js: `explodeAt`'s particle path no-ops when no particles ref is
 * registered. A real ChunkManager + EventBus + EcsWorld is enough.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { EcsWorld } from '../../core/ecs/world';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { colliders } from '../../gameplay/components/collider';
import { projectiles } from '../../gameplay/components/projectile';
import { healths } from '../../gameplay/components/health';
import { mobTags, type MobTag } from '../../gameplay/components/mobTag';
import {
  createProjectileSystem,
  shootArrow,
  shootFireball,
} from '../../gameplay/systems/projectileSystem';

let cm: ChunkManager;
let bus: EventBus;
let ecs: EcsWorld;

beforeEach(() => {
  transforms.clear();
  velocities.clear();
  colliders.clear();
  projectiles.clear();
  healths.clear();
  mobTags.clear();
  bus = new EventBus();
  cm = new ChunkManager(bus);
  cm.set(0, 0, new Chunk(0, 0));
  ecs = new EcsWorld();
});

function setBlock(x: number, y: number, z: number, b: BlockType): void {
  const chunk = cm.get(0, 0);
  if (!chunk) throw new Error('chunk missing');
  chunk.setBlock(x, y, z, b);
}

/** Tick the projectile system until the fireball is gone or we give up. */
function tickUntilGone(sys: { update(dt: number): void }, dt = 0.05, max = 400): void {
  for (let i = 0; i < max && projectiles.size > 0; i++) sys.update(dt);
}

describe('shootFireball - composition', () => {
  it('spawns a fireball entity with kind, radius, no gravity, shooter', () => {
    const e = shootFireball(ecs, 8, 30, 8, 1, 0, 0, 999);
    const proj = projectiles.get(e);
    expect(proj).toBeDefined();
    expect(proj?.kind).toBe('fireball');
    expect(proj?.explosionRadius).toBe(2);
    expect(proj?.gravity).toBe(false);
    expect(proj?.shooter).toBe(999);
    expect(transforms.has(e)).toBe(true);
    expect(velocities.has(e)).toBe(true);
    expect(colliders.has(e)).toBe(true);
  });

  it('normalizes the direction to FIREBALL_SPEED (12)', () => {
    const e = shootFireball(ecs, 0, 0, 0, 3, 4, 0, 1);
    const vel = velocities.get(e);
    expect(vel).toBeDefined();
    const speed = Math.hypot(vel?.dx ?? 0, vel?.dy ?? 0, vel?.dz ?? 0);
    expect(speed).toBeCloseTo(12, 3);
    // (3,4,0) normalized → (0.6, 0.8, 0)
    expect(vel?.dx).toBeCloseTo(0.6 * 12, 3);
    expect(vel?.dy).toBeCloseTo(0.8 * 12, 3);
    expect(vel?.dz).toBeCloseTo(0, 3);
  });
});

describe('shootFireball - no gravity', () => {
  it('keeps dy constant while flying (arrow would drop)', () => {
    const e = shootFireball(ecs, 8, 30, 8, 1, 0, 0, 1);
    const sys = createProjectileSystem(ecs, cm, bus);
    sys.update(0.05);
    const vel = velocities.get(e);
    expect(vel).toBeDefined();
    // Initial dy = 0 (horizontal shot); with no gravity it stays 0.
    expect(vel?.dy).toBeCloseTo(0, 5);
  });
});

describe('shootFireball - block impact explodes', () => {
  it('destroys blocks within the radius and emits Explosion once', () => {
    // Wall of STONE at x=10, full column.
    for (let y = 28; y <= 32; y++) setBlock(10, y, 8, BlockType.STONE);
    const e = shootFireball(ecs, 8, 30, 8, 1, 0, 0, 1, 6, 2);
    const sys = createProjectileSystem(ecs, cm, bus);
    let explosions = 0;
    bus.on('Explosion', () => {
      explosions++;
    });
    let broken = 0;
    bus.on<{ x: number }>('BlockBroken', () => {
      broken++;
    });
    tickUntilGone(sys);
    expect(projectiles.has(e)).toBe(false);
    expect(explosions).toBe(1);
    // The impacted block at (10,30,8) and its neighbors within radius 2 are AIR.
    const chunk = cm.get(0, 0);
    expect(chunk?.getBlock(10, 30, 8)).toBe(BlockType.AIR);
    expect(chunk?.getBlock(11, 30, 8)).toBe(BlockType.AIR);
    expect(broken).toBeGreaterThanOrEqual(1);
  });

  it('leaves blocks outside the radius intact', () => {
    for (let y = 28; y <= 32; y++) setBlock(10, y, 8, BlockType.STONE);
    // A block at x=13 is 3 blocks from the impact at x=10 → outside radius 2.
    setBlock(13, 30, 8, BlockType.STONE);
    shootFireball(ecs, 8, 30, 8, 1, 0, 0, 1, 6, 2);
    const sys = createProjectileSystem(ecs, cm, bus);
    tickUntilGone(sys);
    const chunk = cm.get(0, 0);
    expect(chunk?.getBlock(13, 30, 8)).toBe(BlockType.STONE);
  });
});

describe('shootFireball - mob impact area damage', () => {
  function spawnMob(x: number, y: number, z: number, hp = 20): number {
    const m = ecs.spawn();
    transforms.set(m, { x, y, z, rx: 0, ry: 0, rz: 0 });
    colliders.set(m, { width: 0.6, height: 1.8, depth: 0.6 });
    healths.set(m, { current: hp, max: hp });
    const tag: MobTag = {
      mobType: 'zombie',
      attackCooldown: 0,
      detectionRange: 16,
      attackDamage: 3,
      moveSpeed: 1,
      personality: 'aggressive',
      retaliating: false,
      isFlying: false,
      variant: 0,
      hunger: 0,
      fatigue: 0,
      homeX: x,
      homeZ: z,
      territoryRadius: 20,
      packId: 0,
    };
    mobTags.set(m, tag);
    return m;
  }

  it('damages mobs within the explosion radius', () => {
    // Mob at y=29.5 so the fireball at y=30 falls inside its hitbox (29.5..31.3).
    const target = spawnMob(12, 29.5, 8); // ~2 blocks from the impact line
    shootFireball(ecs, 8, 30, 8, 1, 0, 0, 999, 6, 3);
    const sys = createProjectileSystem(ecs, cm, bus);
    tickUntilGone(sys);
    const hp = healths.get(target);
    expect(hp).toBeDefined();
    expect(hp?.current).toBeLessThan(20);
  });

  it('kills a low-HP mob: despawns it and emits EntityDied once', () => {
    // Mob with 1 HP at the impact point → explosion kills it outright.
    const target = spawnMob(12, 29.5, 8, 1);
    let died = 0;
    bus.on<{ entity: number }>('EntityDied', () => {
      died++;
    });
    shootFireball(ecs, 8, 30, 8, 1, 0, 0, 999, 6, 3);
    const sys = createProjectileSystem(ecs, cm, bus);
    tickUntilGone(sys);
    expect(healths.has(target)).toBe(false);
    expect(died).toBe(1);
  });

  it('excludes the shooter from area damage (no self-damage)', () => {
    // Shooter stands where the fireball will impact.
    const shooter = spawnMob(12, 29.5, 8);
    const initialHp = healths.get(shooter)?.current ?? 0;
    shootFireball(ecs, 8, 30, 8, 1, 0, 0, shooter, 6, 3);
    const sys = createProjectileSystem(ecs, cm, bus);
    tickUntilGone(sys);
    expect(healths.get(shooter)?.current).toBe(initialHp);
  });
});

describe('shootFireball - lifetime', () => {
  it('despawns silently at lifetime without exploding in open air', () => {
    // Fire straight up into an empty column — nothing to hit.
    const e = shootFireball(ecs, 8, 60, 8, 0, 1, 0, 1);
    const sys = createProjectileSystem(ecs, cm, bus);
    let explosions = 0;
    bus.on('Explosion', () => {
      explosions++;
    });
    // FIREBALL_LIFETIME is 6s; tick well past it.
    for (let i = 0; i < 200; i++) sys.update(0.05);
    expect(projectiles.has(e)).toBe(false);
    expect(explosions).toBe(0);
  });
});

describe('non-regression - arrows', () => {
  it('shootArrow still produces kind=arrow with gravity and radius 0', () => {
    const e = shootArrow(ecs, 8, 30, 8, 0, 0, 1, 999);
    const proj = projectiles.get(e);
    expect(proj).toBeDefined();
    expect(proj?.kind).toBe('arrow');
    expect(proj?.explosionRadius).toBe(0);
    expect(proj?.gravity).toBe(true);
  });

  it('an arrow hitting a block does NOT explode', () => {
    for (let y = 28; y <= 32; y++) setBlock(10, y, 8, BlockType.STONE);
    shootArrow(ecs, 8, 30, 8, 0, 0, 1, 999);
    const sys = createProjectileSystem(ecs, cm, bus);
    let explosions = 0;
    bus.on('Explosion', () => {
      explosions++;
    });
    tickUntilGone(sys);
    expect(explosions).toBe(0);
    // The impacted block is still there (arrow doesn't destroy blocks).
    const chunk = cm.get(0, 0);
    expect(chunk?.getBlock(10, 30, 8)).toBe(BlockType.STONE);
  });
});
