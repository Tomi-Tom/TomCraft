/**
 * Phase 7.A — coverage for src/gameplay/systems/tntSystem.ts.
 *
 * Pin the gameplay invariants:
 *   - activateTNT registers a primed TNT that explodes only after its
 *     fuse delay (default 4.0s) has elapsed across one or more update()
 *     calls; it stays armed (no world mutation) before the timer hits 0
 *   - explosion clears every block within a spherical radius (default
 *     R=4) centred on the TNT cell; cells just outside the radius
 *     (Euclidean distance > R) are untouched
 *   - BEDROCK is the only resistant block: it survives even at the
 *     epicentre. (OBSIDIAN is NOT resistant in this implementation —
 *     verify it gets cleared.)
 *   - explosion emits exactly one 'Explosion' event and one
 *     'BlockBroken' event per non-air, non-bedrock cell removed
 *   - damageEntities applies radial falloff: dmg = round((1 - d/R)*20),
 *     entities at the centre take 20, entities beyond R are untouched
 *   - touching a TNT block during an explosion chains it with a 0.5s
 *     fuse rather than dropping a BlockBroken event
 *   - Y bounds: TNT placed below y=0 or above CHUNK_HEIGHT reads AIR
 *     and writes nothing (no throw)
 *   - update() is a no-op when no TNT is primed
 *
 * Builds a real ChunkManager + Chunk so we exercise the world layer
 * (Chunk.getBlock / setBlock via worldToChunk/worldToLocal) without
 * mocking it, mirroring src/tests/world/fluidInteractions.test.ts and
 * src/tests/gameplay/fallingBlockSystem.test.ts.
 *
 * activeTNTs is a module-level singleton inside tntSystem.ts; we drain
 * it in beforeEach by running an update() with a large dt against an
 * empty world so any leftover from a failing test is fired safely
 * before the next case starts.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { EcsWorld } from '../../core/ecs/world';
import { transforms } from '../../gameplay/components/transform';
import { healths, IFRAME_DURATION } from '../../gameplay/components/health';
import { playerTags } from '../../gameplay/components/playerTag';
import { activateTNT, createTNTSystem } from '../../gameplay/systems/tntSystem';

let cm: ChunkManager;
let bus: EventBus;
let ecs: EcsWorld;

beforeEach(() => {
  // Module-level component stores leak across tests; clear before each
  // case so the queryEntities() walk inside damageEntities only sees
  // the entities this test spawned.
  transforms.clear();
  healths.clear();
  playerTags.clear();

  bus = new EventBus();
  cm = new ChunkManager(bus);
  // Most tests use cells around (8, 30, 8) which sit inside the chunk
  // at (0, 0). A radius-4 sphere stays well inside one 16x64x16 chunk.
  cm.set(0, 0, new Chunk(0, 0));
  ecs = new EcsWorld();

  // Drain any TNT left primed by a previous (possibly failing) test.
  // With cleared component stores and a fresh ChunkManager, an
  // explosion at coordinates pointing into a missing chunk reads AIR
  // and writes nothing, so this is a safe purge.
  const drainCm = new ChunkManager(new EventBus());
  const drainBus = new EventBus();
  const drainSys = createTNTSystem(ecs, drainCm, drainBus);
  drainSys.update(1000);
});

function setBlock(x: number, y: number, z: number, b: BlockType): void {
  const chunk = cm.get(0, 0);
  if (!chunk) throw new Error('chunk missing');
  chunk.setBlock(x, y, z, b);
}

function getBlock(x: number, y: number, z: number): BlockType {
  const chunk = cm.get(0, 0);
  if (!chunk) throw new Error('chunk missing');
  return chunk.getBlock(x, y, z);
}

function fillSolidBox(cx: number, cy: number, cz: number, half: number, type: BlockType): void {
  for (let dx = -half; dx <= half; dx++)
    for (let dy = -half; dy <= half; dy++)
      for (let dz = -half; dz <= half; dz++) {
        setBlock(cx + dx, cy + dy, cz + dz, type);
      }
}

describe('activateTNT + fuse timing', () => {
  it('does NOT explode before the fuse delay has elapsed', () => {
    setBlock(8, 30, 8, BlockType.STONE);
    let exploded = 0;
    bus.on('Explosion', () => {
      exploded++;
    });
    activateTNT(8, 30, 8, 1.0);
    const sys = createTNTSystem(ecs, cm, bus);

    sys.update(0.5);
    expect(exploded).toBe(0);
    // The world is still untouched while the fuse burns.
    expect(getBlock(8, 30, 8)).toBe(BlockType.STONE);
  });

  it('fires exactly one Explosion event when the fuse hits 0', () => {
    let exploded = 0;
    bus.on('Explosion', () => {
      exploded++;
    });
    activateTNT(8, 30, 8, 1.0);
    const sys = createTNTSystem(ecs, cm, bus);

    sys.update(0.6);
    sys.update(0.6); // total 1.2s ≥ 1.0s fuse
    expect(exploded).toBe(1);
  });

  it('explodes immediately when fuse=0 on the first update tick', () => {
    let exploded = 0;
    bus.on('Explosion', () => {
      exploded++;
    });
    activateTNT(8, 30, 8, 0);
    const sys = createTNTSystem(ecs, cm, bus);
    sys.update(0.016);
    expect(exploded).toBe(1);
  });
});

describe('explosion destroys blocks within a spherical radius', () => {
  it('clears the block at the epicentre and direct neighbours', () => {
    fillSolidBox(8, 30, 8, 4, BlockType.STONE);
    activateTNT(8, 30, 8, 0);
    const sys = createTNTSystem(ecs, cm, bus);
    sys.update(0.016);

    // Epicentre and the 6 cardinal neighbours sit well inside R=4.
    expect(getBlock(8, 30, 8)).toBe(BlockType.AIR);
    expect(getBlock(9, 30, 8)).toBe(BlockType.AIR);
    expect(getBlock(7, 30, 8)).toBe(BlockType.AIR);
    expect(getBlock(8, 31, 8)).toBe(BlockType.AIR);
    expect(getBlock(8, 29, 8)).toBe(BlockType.AIR);
    expect(getBlock(8, 30, 9)).toBe(BlockType.AIR);
    expect(getBlock(8, 30, 7)).toBe(BlockType.AIR);
  });

  it('leaves a block just outside the spherical radius untouched', () => {
    // (5,30,8) is dx=-3,dy=0,dz=0 → dist=3, INSIDE R=4 → cleared.
    // (4,30,8) is dx=-4,dy=0,dz=0 → dist=4 ≤ R, INSIDE → cleared.
    // (3,30,8) is dx=-5         → dist=5 > 4, OUTSIDE → preserved.
    setBlock(3, 30, 8, BlockType.STONE);
    setBlock(4, 30, 8, BlockType.STONE);
    activateTNT(8, 30, 8, 0);
    const sys = createTNTSystem(ecs, cm, bus);
    sys.update(0.016);

    expect(getBlock(4, 30, 8)).toBe(BlockType.AIR);
    expect(getBlock(3, 30, 8)).toBe(BlockType.STONE);
  });

  it('emits one BlockBroken event per non-air block destroyed', () => {
    // Place exactly two stones, both inside R=4. We expect 2 BlockBroken.
    setBlock(8, 30, 8, BlockType.STONE);
    setBlock(9, 30, 8, BlockType.STONE);
    let broken = 0;
    bus.on('BlockBroken', () => {
      broken++;
    });
    activateTNT(8, 30, 8, 0);
    const sys = createTNTSystem(ecs, cm, bus);
    sys.update(0.016);

    expect(broken).toBe(2);
  });
});

describe('block resistance', () => {
  it('BEDROCK at the epicentre survives the blast and emits no BlockBroken', () => {
    setBlock(8, 30, 8, BlockType.BEDROCK);
    let bedrockBroken = 0;
    bus.on<{ blockType: BlockType }>('BlockBroken', (e) => {
      if (e.blockType === BlockType.BEDROCK) bedrockBroken++;
    });
    activateTNT(8, 30, 8, 0);
    const sys = createTNTSystem(ecs, cm, bus);
    sys.update(0.016);

    expect(getBlock(8, 30, 8)).toBe(BlockType.BEDROCK);
    expect(bedrockBroken).toBe(0);
  });

  it('OBSIDIAN is destroyed (this implementation only protects BEDROCK)', () => {
    // Documents the actual behaviour: OBSIDIAN does NOT resist TNT
    // here, despite real-Minecraft semantics. If that ever changes,
    // this test will flag the regression so the change is intentional.
    setBlock(8, 30, 8, BlockType.OBSIDIAN);
    activateTNT(8, 30, 8, 0);
    const sys = createTNTSystem(ecs, cm, bus);
    sys.update(0.016);
    expect(getBlock(8, 30, 8)).toBe(BlockType.AIR);
  });
});

describe('radial damage to entities with health', () => {
  function spawnMob(x: number, y: number, z: number, hp = 20): number {
    const e = ecs.spawn();
    transforms.set(e, { x, y, z, rx: 0, ry: 0, rz: 0 });
    healths.set(e, { current: hp, max: hp });
    return e;
  }

  it('a mob at the epicentre takes the full 20 damage', () => {
    const e = spawnMob(8, 30, 8);
    activateTNT(8, 30, 8, 0);
    const sys = createTNTSystem(ecs, cm, bus);
    sys.update(0.016);

    const hp = healths.get(e);
    expect(hp).toBeDefined();
    if (!hp) return;
    expect(hp.current).toBe(0);
    // Iframes are stamped on hit so the same blast doesn't tick twice
    // through some other code path; pin the stamp.
    expect(hp.iframeCooldown).toBe(IFRAME_DURATION);
  });

  it('falls off with distance: a mob at d=2 takes (1-2/4)*20 = 10 damage', () => {
    const e = spawnMob(10, 30, 8); // dist = 2 from (8,30,8) with R=4
    activateTNT(8, 30, 8, 0);
    const sys = createTNTSystem(ecs, cm, bus);
    sys.update(0.016);

    const hp = healths.get(e);
    expect(hp).toBeDefined();
    if (!hp) return;
    expect(hp.current).toBe(20 - 10);
  });

  it('a mob beyond the radius is untouched (no health change, no iframe stamp)', () => {
    // dist = 10 from (8,30,8) → outside R=4
    const e = spawnMob(18, 30, 8);
    activateTNT(8, 30, 8, 0);
    const sys = createTNTSystem(ecs, cm, bus);
    sys.update(0.016);

    const hp = healths.get(e);
    expect(hp).toBeDefined();
    if (!hp) return;
    expect(hp.current).toBe(20);
    expect(hp.iframeCooldown).toBeUndefined();
  });
});

describe('TNT chains other TNT blocks', () => {
  it('a TNT block caught in the blast is re-armed (0.5s fuse) instead of broken', () => {
    // Place a second TNT block one cell away from the epicentre.
    setBlock(9, 30, 8, BlockType.TNT);

    let broken = 0;
    let explosions = 0;
    bus.on<{ blockType: BlockType }>('BlockBroken', (e) => {
      if (e.blockType === BlockType.TNT) broken++;
    });
    bus.on('Explosion', () => {
      explosions++;
    });

    activateTNT(8, 30, 8, 0);
    const sys = createTNTSystem(ecs, cm, bus);
    sys.update(0.016); // first explosion fires, neighbour TNT primed

    // Neighbour TNT must have been picked up by activateTNT, NOT
    // emitted as a BlockBroken event.
    expect(broken).toBe(0);
    expect(explosions).toBe(1);
    // Cell is cleared either way (setBlock(AIR) ran before the chain
    // branch), so the world reflects the consumed TNT.
    expect(getBlock(9, 30, 8)).toBe(BlockType.AIR);

    // The chained TNT has a 0.5s fuse — half a second of updates must
    // produce the second explosion.
    sys.update(0.6);
    expect(explosions).toBe(2);
  });
});

describe('out-of-world cells are tolerated', () => {
  it('TNT primed below y=0 explodes without throwing and writes nothing', () => {
    let exploded = 0;
    bus.on('Explosion', () => {
      exploded++;
    });
    activateTNT(8, -5, 8, 0);
    const sys = createTNTSystem(ecs, cm, bus);
    expect(() => sys.update(0.016)).not.toThrow();
    expect(exploded).toBe(1);
    // Sanity: the in-bounds floor is still empty.
    expect(getBlock(8, 0, 8)).toBe(BlockType.AIR);
  });

  it('update() with no primed TNT is a silent no-op', () => {
    let exploded = 0;
    bus.on('Explosion', () => {
      exploded++;
    });
    setBlock(8, 30, 8, BlockType.STONE);
    const sys = createTNTSystem(ecs, cm, bus);
    expect(() => sys.update(0.5)).not.toThrow();
    expect(exploded).toBe(0);
    expect(getBlock(8, 30, 8)).toBe(BlockType.STONE);
  });
});
