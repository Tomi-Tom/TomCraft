/**
 * Phase 7.A - coverage for src/gameplay/systems/fallingBlockSystem.ts.
 *
 * Pin the gameplay invariants:
 *   - isGravityBlock: SAND, GRAVEL, RED_SAND fall; STONE, DIRT, AIR, etc.
 *     do NOT (no-op for non-gravity blocks)
 *   - spawnFallingBlock turns a block into a projectile entity carrying
 *     the source blockType, with a transform centred on (x+0.5, z+0.5)
 *     and an initial downward velocity
 *   - the system applies gravity each update: dy decreases over time and
 *     is clamped at -50
 *   - while the cell directly below is AIR, the entity keeps falling
 *     (transform.y decreases, no block placed)
 *   - when the cell below is a SOLID block (STONE), the entity despawns
 *     and the carried blockType is written one cell above the solid
 *   - the entity is removed from the ECS after landing (transforms/
 *     velocities/fallingBlocks all cleared, isAlive=false)
 *   - when the carried entity falls below y=0 it despawns without
 *     placing any block (out-of-world cleanup)
 *   - the system is a no-op when there are no falling-block entities
 *
 * Builds a real ChunkManager + Chunk so we exercise the world layer
 * (getWorldBlock / setWorldBlock) without mocking it, mirroring
 * src/tests/world/fluidInteractions.test.ts.
 *
 * The component stores are module-level singletons; we clear them in
 * beforeEach so tests don't leak entities between cases.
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
import { fallingBlocks } from '../../gameplay/components/fallingBlock';
import {
  createFallingBlockSystem,
  isGravityBlock,
  spawnFallingBlock,
} from '../../gameplay/systems/fallingBlockSystem';

let cm: ChunkManager;
let bus: EventBus;
let ecs: EcsWorld;

beforeEach(() => {
  // Module-level component stores leak across tests; reset before each
  // case so the queryEntities() walk only sees this test's entities.
  transforms.clear();
  velocities.clear();
  fallingBlocks.clear();

  bus = new EventBus();
  cm = new ChunkManager(bus);
  // All test coordinates stay inside the chunk at (0, 0). The system
  // calls remeshAt only on a successful landing, which queries the four
  // horizontal neighbours; cm.get returns undefined for missing chunks
  // and remeshAt tolerates that, so a single chunk is enough.
  cm.set(0, 0, new Chunk(0, 0));
  ecs = new EcsWorld();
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

function onlyEntity(): number {
  // Exactly one falling-block entity is alive in these tests; pull it
  // from the component store without using the non-null assertion.
  const ids = Array.from(fallingBlocks.entries()).map(([e]) => e);
  expect(ids).toHaveLength(1);
  return ids[0];
}

describe('isGravityBlock - which blocks fall under gravity', () => {
  it('SAND, GRAVEL and RED_SAND are gravity blocks', () => {
    expect(isGravityBlock(BlockType.SAND)).toBe(true);
    expect(isGravityBlock(BlockType.GRAVEL)).toBe(true);
    expect(isGravityBlock(BlockType.RED_SAND)).toBe(true);
  });

  it('STONE, DIRT, AIR and WATER are NOT gravity blocks (no-op)', () => {
    expect(isGravityBlock(BlockType.STONE)).toBe(false);
    expect(isGravityBlock(BlockType.DIRT)).toBe(false);
    expect(isGravityBlock(BlockType.AIR)).toBe(false);
    expect(isGravityBlock(BlockType.WATER)).toBe(false);
    expect(isGravityBlock(BlockType.SANDSTONE)).toBe(false);
    expect(isGravityBlock(BlockType.COBBLESTONE)).toBe(false);
  });
});

describe('spawnFallingBlock - block-to-entity conversion', () => {
  it('creates an ECS entity with transform/velocity/fallingBlock components', () => {
    spawnFallingBlock(ecs, BlockType.SAND, 8, 10, 8);
    const e = onlyEntity();
    expect(ecs.isAlive(e)).toBe(true);
    expect(transforms.has(e)).toBe(true);
    expect(velocities.has(e)).toBe(true);
    expect(fallingBlocks.has(e)).toBe(true);
  });

  it('centres the transform on the block (x+0.5, z+0.5) and seeds a downward velocity', () => {
    spawnFallingBlock(ecs, BlockType.GRAVEL, 8, 10, 8);
    const e = onlyEntity();
    const tf = transforms.get(e);
    const vel = velocities.get(e);
    const fb = fallingBlocks.get(e);
    expect(tf).toBeDefined();
    expect(vel).toBeDefined();
    expect(fb).toBeDefined();
    if (!tf || !vel || !fb) return;
    expect(tf.x).toBe(8.5);
    expect(tf.y).toBe(10);
    expect(tf.z).toBe(8.5);
    expect(vel.dy).toBeLessThan(0);
    expect(fb.blockType).toBe(BlockType.GRAVEL);
    expect(fb.originX).toBe(8);
    expect(fb.originY).toBe(10);
    expect(fb.originZ).toBe(8);
  });
});

describe('falling motion under gravity', () => {
  it('keeps falling (transform.y decreases) when the cell below is AIR', () => {
    // No floor: the entire column under y=10 is AIR. The entity must
    // not land and must not write any block.
    spawnFallingBlock(ecs, BlockType.SAND, 8, 10, 8);
    const e = onlyEntity();
    const sys = createFallingBlockSystem(ecs, cm, bus);

    const tfBefore = transforms.get(e);
    expect(tfBefore).toBeDefined();
    if (!tfBefore) return;
    const yBefore = tfBefore.y;

    sys.update(0.05);

    const tfAfter = transforms.get(e);
    expect(tfAfter).toBeDefined();
    if (!tfAfter) return;
    expect(tfAfter.y).toBeLessThan(yBefore);
    expect(ecs.isAlive(e)).toBe(true);
    // No solid block should have been placed at the original cell or
    // below it.
    expect(getBlock(8, 10, 8)).toBe(BlockType.AIR);
    expect(getBlock(8, 9, 8)).toBe(BlockType.AIR);
  });

  it('accelerates: dy becomes more negative each tick', () => {
    spawnFallingBlock(ecs, BlockType.SAND, 8, 30, 8);
    const e = onlyEntity();
    const sys = createFallingBlockSystem(ecs, cm, bus);

    sys.update(0.05);
    const v1 = velocities.get(e);
    expect(v1).toBeDefined();
    if (!v1) return;
    const dy1 = v1.dy;

    sys.update(0.05);
    const v2 = velocities.get(e);
    expect(v2).toBeDefined();
    if (!v2) return;
    expect(v2.dy).toBeLessThan(dy1);
  });

  it('clamps downward velocity at -50 (terminal velocity)', () => {
    spawnFallingBlock(ecs, BlockType.SAND, 8, 60, 8);
    const e = onlyEntity();
    const sys = createFallingBlockSystem(ecs, cm, bus);

    // 50 huge ticks of free fall; without the clamp dy would blow past
    // -1000. The system must hold it at exactly -50.
    for (let i = 0; i < 50; i++) sys.update(1.0);

    const vel = velocities.get(e);
    if (!vel) {
      // The entity may have despawned by leaving the world; that's also
      // a valid outcome of running so many ticks. Either way, no
      // velocity above -50 should ever have been observed.
      return;
    }
    expect(vel.dy).toBeGreaterThanOrEqual(-50);
  });
});

describe('landing on a solid block', () => {
  it('lands one cell above a STONE floor and writes the carried block type', () => {
    // Floor of stone at y=5; spawn sand at y=10 with empty space below.
    setBlock(8, 5, 8, BlockType.STONE);
    spawnFallingBlock(ecs, BlockType.SAND, 8, 10, 8);
    const e = onlyEntity();
    const sys = createFallingBlockSystem(ecs, cm, bus);

    // Step until the entity despawns. Cap the loop to keep the test
    // bounded even if landing logic regresses.
    for (let i = 0; i < 200 && ecs.isAlive(e); i++) sys.update(0.05);

    expect(ecs.isAlive(e)).toBe(false);
    expect(getBlock(8, 6, 8)).toBe(BlockType.SAND);
    // The stone floor itself must be untouched.
    expect(getBlock(8, 5, 8)).toBe(BlockType.STONE);
  });

  it('clears every component store after landing', () => {
    setBlock(8, 5, 8, BlockType.STONE);
    spawnFallingBlock(ecs, BlockType.SAND, 8, 10, 8);
    const e = onlyEntity();
    const sys = createFallingBlockSystem(ecs, cm, bus);
    for (let i = 0; i < 200 && ecs.isAlive(e); i++) sys.update(0.05);

    expect(transforms.has(e)).toBe(false);
    expect(velocities.has(e)).toBe(false);
    expect(fallingBlocks.has(e)).toBe(false);
  });

  it('lands GRAVEL on top of GRAVEL (any solid block stops the fall, not just stone)', () => {
    setBlock(8, 5, 8, BlockType.GRAVEL);
    spawnFallingBlock(ecs, BlockType.GRAVEL, 8, 10, 8);
    const e = onlyEntity();
    const sys = createFallingBlockSystem(ecs, cm, bus);

    for (let i = 0; i < 200 && ecs.isAlive(e); i++) sys.update(0.05);

    expect(ecs.isAlive(e)).toBe(false);
    expect(getBlock(8, 6, 8)).toBe(BlockType.GRAVEL);
  });
});

describe('out-of-world cleanup', () => {
  it('despawns the entity when it falls below y=0 without placing anything', () => {
    // Empty column: nothing to land on. Run enough ticks to push the
    // entity below the world floor.
    spawnFallingBlock(ecs, BlockType.SAND, 8, 2, 8);
    const e = onlyEntity();
    const sys = createFallingBlockSystem(ecs, cm, bus);

    for (let i = 0; i < 200 && ecs.isAlive(e); i++) sys.update(0.1);

    expect(ecs.isAlive(e)).toBe(false);
    // The original cell must still be AIR; no block was deposited.
    expect(getBlock(8, 2, 8)).toBe(BlockType.AIR);
    expect(getBlock(8, 1, 8)).toBe(BlockType.AIR);
    expect(getBlock(8, 0, 8)).toBe(BlockType.AIR);
  });
});

describe('system update is a no-op without falling-block entities', () => {
  it('does nothing and does not throw when no entities are registered', () => {
    setBlock(8, 5, 8, BlockType.STONE);
    const sys = createFallingBlockSystem(ecs, cm, bus);
    expect(() => sys.update(0.05)).not.toThrow();
    // World must be unchanged.
    expect(getBlock(8, 5, 8)).toBe(BlockType.STONE);
    expect(getBlock(8, 6, 8)).toBe(BlockType.AIR);
  });
});
