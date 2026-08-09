/**
 * Phase 7.A — coverage for src/gameplay/systems/projectileSystem.ts.
 *
 * Pin the projectile invariants:
 *   - shootArrow spawns an entity carrying a Projectile + Transform +
 *     Velocity + Collider, with damage scaled by power and shooter id
 *   - the system applies gravity each tick (vel.dy decreases), and
 *     transforms move along velocity (ballistic drop)
 *   - hitting a SOLID block stops the projectile and despawns it
 *     (no damage to mobs in that tick)
 *   - hitting a mob's AABB applies damage exactly once and despawns
 *     the projectile; lethal damage emits EntityDied + despawns the mob
 *   - the shooter is never auto-hit even if the projectile passes
 *     through the shooter's own AABB (no friendly fire / self damage)
 *   - projectiles auto-despawn after MAX_LIFETIME (5 s)
 *   - falling out of the world (y < 0 or y >= CHUNK_HEIGHT) despawns
 *   - entities without a transform/velocity are cleaned up (defensive)
 *
 * Builds a real ChunkManager + Chunk so the world layer is exercised
 * unmocked, mirroring src/tests/world/fluidInteractions.test.ts and
 * src/tests/gameplay/fallingBlockSystem.test.ts. Component stores are
 * module-level singletons so we clear them in beforeEach.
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
import { createProjectileSystem, shootArrow } from '../../gameplay/systems/projectileSystem';

let cm: ChunkManager;
let bus: EventBus;
let ecs: EcsWorld;

beforeEach(() => {
  // Module-level component stores leak across tests; reset before each
  // case so queries only see this test's entities.
  transforms.clear();
  velocities.clear();
  colliders.clear();
  projectiles.clear();
  healths.clear();
  mobTags.clear();

  bus = new EventBus();
  cm = new ChunkManager(bus);
  // All test coordinates stay inside the chunk at (0, 0). Block-collision
  // checks fall through to "solid" when no chunk is loaded, so seeding
  // a single empty chunk is enough to make AIR the default for in-world
  // queries.
  cm.set(0, 0, new Chunk(0, 0));
  ecs = new EcsWorld();
});

function setBlock(x: number, y: number, z: number, b: BlockType): void {
  const chunk = cm.get(0, 0);
  if (!chunk) throw new Error('chunk missing');
  chunk.setBlock(x, y, z, b);
}

function onlyProjectile(): number {
  // Exactly one projectile entity is alive in these tests.
  const ids = Array.from(projectiles.entries()).map(([e]) => e);
  expect(ids).toHaveLength(1);
  return ids[0];
}

function spawnMob(ecsWorld: EcsWorld, x: number, y: number, z: number, hp = 20): number {
  const e = ecsWorld.spawn();
  transforms.set(e, { x, y, z, rx: 0, ry: 0, rz: 0 });
  velocities.set(e, { dx: 0, dy: 0, dz: 0 });
  colliders.set(e, { width: 0.6, height: 1.8, depth: 0.6 });
  healths.set(e, { current: hp, max: hp });
  const tag: MobTag = {
    mobType: 'zombie',
    attackCooldown: 0,
    detectionRange: 16,
    attackDamage: 2,
    moveSpeed: 1,
    personality: 'aggressive',
    retaliating: false,
    isFlying: false,
    variant: 0,
    hunger: 0,
    fatigue: 0,
    homeX: x,
    homeZ: z,
    territoryRadius: 0,
    packId: 0,
  };
  mobTags.set(e, tag);
  return e;
}

describe('shootArrow — entity composition & damage scaling', () => {
  it('spawns a projectile entity with Transform/Velocity/Collider/Projectile', () => {
    shootArrow(ecs, 8, 30, 8, 0, 0, 1, /*shooter*/ 999);
    const e = onlyProjectile();
    expect(ecs.isAlive(e)).toBe(true);
    expect(transforms.has(e)).toBe(true);
    expect(velocities.has(e)).toBe(true);
    expect(colliders.has(e)).toBe(true);
    const proj = projectiles.get(e);
    expect(proj).toBeDefined();
    if (!proj) return;
    expect(proj.shooter).toBe(999);
    expect(proj.lifetime).toBe(0);
    // Full draw: round(1 * 6) = 6 damage.
    expect(proj.damage).toBe(6);
  });

  it('clamps damage to [1, 9] and starts position at the spawn coords', () => {
    // Tiny power → clamped to min 1.
    shootArrow(ecs, 1, 2, 3, 0, 0, 0, /*shooter*/ 1);
    const tinyId = onlyProjectile();
    const tinyProj = projectiles.get(tinyId);
    const tinyTf = transforms.get(tinyId);
    expect(tinyProj).toBeDefined();
    expect(tinyTf).toBeDefined();
    if (!tinyProj || !tinyTf) return;
    expect(tinyProj.damage).toBe(1);
    expect(tinyTf.x).toBe(1);
    expect(tinyTf.y).toBe(2);
    expect(tinyTf.z).toBe(3);

    // Reset and shoot with huge power → clamped to 9.
    projectiles.clear();
    transforms.clear();
    velocities.clear();
    colliders.clear();
    shootArrow(ecs, 0, 0, 0, 0, 0, 100, /*shooter*/ 1);
    const bigProj = projectiles.get(onlyProjectile());
    expect(bigProj).toBeDefined();
    if (!bigProj) return;
    expect(bigProj.damage).toBe(9);
  });
});

describe('ballistic motion — gravity drop & velocity-driven movement', () => {
  it('moves the projectile along its velocity vector each tick', () => {
    // Aim flat along +x: ry = -PI/2 → dx = +speed, dz = 0.
    shootArrow(ecs, 8, 30, 8, 0, -Math.PI / 2, 1, /*shooter*/ 1);
    const e = onlyProjectile();
    const tfBefore = transforms.get(e);
    expect(tfBefore).toBeDefined();
    if (!tfBefore) return;
    const xBefore = tfBefore.x;
    const zBefore = tfBefore.z;

    const sys = createProjectileSystem(ecs, cm, bus);
    sys.update(0.05);

    const tfAfter = transforms.get(e);
    expect(tfAfter).toBeDefined();
    if (!tfAfter) return;
    expect(tfAfter.x).toBeGreaterThan(xBefore);
    // No z motion when ry = -PI/2 and rx = 0.
    expect(Math.abs(tfAfter.z - zBefore)).toBeLessThan(1e-6);
  });

  it('applies gravity: dy decreases each tick (ballistic drop)', () => {
    // Aim flat: rx = 0 → initial dy = 0, gravity does the work.
    shootArrow(ecs, 8, 40, 8, 0, -Math.PI / 2, 1, /*shooter*/ 1);
    const e = onlyProjectile();
    const v0 = velocities.get(e);
    expect(v0).toBeDefined();
    if (!v0) return;
    expect(v0.dy).toBeCloseTo(0, 10);

    const sys = createProjectileSystem(ecs, cm, bus);
    sys.update(0.05);

    const v1 = velocities.get(e);
    expect(v1).toBeDefined();
    if (!v1) return;
    // Snapshot the scalar — velocities.get returns the live mutable
    // ref, so a later tick would otherwise rewrite our "before" value.
    const dy1 = v1.dy;
    expect(dy1).toBeLessThan(0);

    sys.update(0.05);
    const v2 = velocities.get(e);
    expect(v2).toBeDefined();
    if (!v2) return;
    expect(v2.dy).toBeLessThan(dy1);
  });
});

describe('block collision — solid block stops the arrow', () => {
  it('despawns the projectile when it enters a solid block (no damage emitted)', () => {
    // Wall of stone at x=10. Aim flat along +x so the arrow flies into it.
    for (let y = 28; y <= 32; y++) setBlock(10, y, 8, BlockType.STONE);

    let died = 0;
    bus.on('EntityDied', () => died++);

    shootArrow(ecs, 8, 30, 8, 0, -Math.PI / 2, 1, /*shooter*/ 1);
    const e = onlyProjectile();
    const sys = createProjectileSystem(ecs, cm, bus);

    // Step until the projectile is gone (its entity is despawned). Cap
    // the loop to keep the test bounded if collision logic regresses.
    for (let i = 0; i < 200 && projectiles.has(e); i++) sys.update(0.05);

    expect(projectiles.has(e)).toBe(false);
    expect(transforms.has(e)).toBe(false);
    expect(velocities.has(e)).toBe(false);
    // Wall is intact and no entity died (no mob present anyway).
    expect(died).toBe(0);
  });
});

describe('mob hit — damage application & despawn', () => {
  it('damages the mob inside its AABB and despawns the projectile', () => {
    // Mob at (12, 30, 8). Arrow fired from (8, ~31, 8) flat along +x at
    // full draw (damage = 6) — speed 25 covers the 4 blocks fast.
    const mob = spawnMob(ecs, 12, 30, 8, /*hp*/ 20);
    shootArrow(ecs, 8, 30.5, 8, 0, -Math.PI / 2, 1, /*shooter*/ 999);
    const arrow = onlyProjectile();
    const sys = createProjectileSystem(ecs, cm, bus);

    let mobHurtCount = 0;
    bus.on('MobHurt', () => mobHurtCount++);

    for (let i = 0; i < 200 && projectiles.has(arrow); i++) sys.update(0.02);

    // Arrow is gone, mob is alive but hurt by exactly the projectile's
    // damage value (6 at full draw).
    expect(projectiles.has(arrow)).toBe(false);
    expect(ecs.isAlive(mob)).toBe(true);
    const hp = healths.get(mob);
    expect(hp).toBeDefined();
    if (!hp) return;
    expect(hp.current).toBe(14);
    expect(mobHurtCount).toBe(1);
  });

  it('lethal hit despawns the mob and emits EntityDied', () => {
    // 1 HP mob at full draw (6 dmg) → must die.
    const mob = spawnMob(ecs, 12, 30, 8, /*hp*/ 1);
    shootArrow(ecs, 8, 30.5, 8, 0, -Math.PI / 2, 1, /*shooter*/ 999);
    const sys = createProjectileSystem(ecs, cm, bus);

    let died = 0;
    bus.on<{ entity: number }>('EntityDied', (d) => {
      if (d.entity === mob) died++;
    });

    for (let i = 0; i < 200 && ecs.isAlive(mob); i++) sys.update(0.02);

    expect(ecs.isAlive(mob)).toBe(false);
    expect(died).toBe(1);
    // Mob component stores cleaned up by applyArrowDamage.
    expect(transforms.has(mob)).toBe(false);
    expect(healths.has(mob)).toBe(false);
    expect(mobTags.has(mob)).toBe(false);
  });
});

describe('no friendly fire — shooter is never auto-hit', () => {
  it('does not damage the shooter even when the arrow overlaps the shooter AABB', () => {
    // The shooter IS a mob (e.g. a skeleton firing at a target). Place
    // them at (8, 30, 8) with the arrow spawning right inside their
    // AABB. The arrow flies +x and must skip the shooter.
    const shooter = spawnMob(ecs, 8, 30, 8, /*hp*/ 20);
    shootArrow(ecs, 8, 30.5, 8, 0, -Math.PI / 2, 1, shooter);
    const arrow = onlyProjectile();
    const sys = createProjectileSystem(ecs, cm, bus);

    let shooterHurt = 0;
    bus.on<{ entity: number }>('MobHurt', (d) => {
      if (d.entity === shooter) shooterHurt++;
    });

    // One tick is enough for findMobHit() to scan AABBs.
    sys.update(0.01);

    const hp = healths.get(shooter);
    expect(hp).toBeDefined();
    if (!hp) return;
    expect(hp.current).toBe(20); // untouched
    expect(shooterHurt).toBe(0);
    // Shooter still alive, arrow either still flying or stopped by
    // something else — never by hitting the shooter.
    expect(ecs.isAlive(shooter)).toBe(true);
    if (projectiles.has(arrow)) {
      // If the arrow survived the tick, the shooter must still be the
      // recorded shooter — nothing rewrote the projectile state.
      const proj = projectiles.get(arrow);
      expect(proj).toBeDefined();
      if (proj) expect(proj.shooter).toBe(shooter);
    }
  });
});

describe('lifetime & out-of-world despawn', () => {
  it('despawns the projectile after MAX_LIFETIME (5 s) even with no collision', () => {
    // Aim straight up so gravity pulls the arrow back down without ever
    // reaching the wall. With dt=0.5s and 12 ticks we cross the 5s
    // lifetime budget.
    shootArrow(ecs, 8, 30, 8, -Math.PI / 2, 0, 0.1, /*shooter*/ 1);
    const e = onlyProjectile();
    const sys = createProjectileSystem(ecs, cm, bus);

    // First tick — proj should still be alive (lifetime = 0.5s).
    sys.update(0.5);

    // Now run enough ticks to push lifetime past 5 s.
    for (let i = 0; i < 20 && projectiles.has(e); i++) sys.update(0.5);

    expect(projectiles.has(e)).toBe(false);
    expect(transforms.has(e)).toBe(false);
    expect(velocities.has(e)).toBe(false);
  });

  it('despawns when the projectile leaves the world vertically (y < 0)', () => {
    // Spawn just above y=0 with a downward shot — gravity + initial
    // dy<0 (rx > 0 → dy = -sin(rx) * speed) push it under the floor
    // fast.
    shootArrow(ecs, 8, 1, 8, Math.PI / 2, 0, 1, /*shooter*/ 1);
    const e = onlyProjectile();
    const sys = createProjectileSystem(ecs, cm, bus);

    for (let i = 0; i < 100 && projectiles.has(e); i++) sys.update(0.05);

    expect(projectiles.has(e)).toBe(false);
  });
});

describe('createProjectileSystem — scheduler integration', () => {
  it('exposes the expected name and ticks projectiles through update()', () => {
    const sys = createProjectileSystem(ecs, cm, bus);
    expect(sys.name).toBe('projectile');

    shootArrow(ecs, 8, 30, 8, 0, -Math.PI / 2, 1, /*shooter*/ 1);
    const e = onlyProjectile();
    const tf0 = transforms.get(e);
    expect(tf0).toBeDefined();
    if (!tf0) return;
    const x0 = tf0.x;

    sys.update(0.05);

    const tf1 = transforms.get(e);
    expect(tf1).toBeDefined();
    if (!tf1) return;
    expect(tf1.x).toBeGreaterThan(x0);
  });

  it('is a no-op when there are no projectile entities', () => {
    const sys = createProjectileSystem(ecs, cm, bus);
    expect(() => sys.update(0.05)).not.toThrow();
    expect(projectiles.size).toBe(0);
  });
});
