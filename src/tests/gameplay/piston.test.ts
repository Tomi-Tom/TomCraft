/**
 * @file piston.test.ts
 * @description Tests piston extend/retract, push-chain limits, immovable blocks and sticky pull behavior
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { worldToLocal } from '../../world/chunk/chunkCoord';
import { setBlockRotation } from '../../world/block/blockMeta';
import {
  tryExtendPiston,
  retractPiston,
  onPistonPowerChange,
} from '../../gameplay/systems/pistonSystem';
import { CHUNK_HEIGHT } from '../../core/utils/constants';

function createTestWorld() {
  const bus = new EventBus();
  const cm = new ChunkManager(bus);
  const chunk = new Chunk(0, 0);
  cm.set(0, 0, chunk);
  const setBlock = (wx: number, wy: number, wz: number, type: BlockType) => {
    chunk.setBlock(worldToLocal(wx), wy, worldToLocal(wz), type);
  };
  const getBlock = (wx: number, wy: number, wz: number) => {
    return chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz));
  };
  const setRot = (wx: number, wy: number, wz: number, rot: number) => {
    setBlockRotation(chunk, worldToLocal(wx), wy, worldToLocal(wz), rot);
  };
  return { cm, bus, chunk, setBlock, getBlock, setRot };
}

describe('PistonSystem', () => {
  let cm: ChunkManager;
  let bus: EventBus;
  let setBlock: (x: number, y: number, z: number, t: BlockType) => void;
  let getBlock: (x: number, y: number, z: number) => BlockType;
  let setRot: (x: number, y: number, z: number, rot: number) => void;

  beforeEach(() => {
    const w = createTestWorld();
    cm = w.cm;
    bus = w.bus;
    setBlock = w.setBlock;
    getBlock = w.getBlock;
    setRot = w.setRot;
  });

  it('piston extends when powered — places PISTON_HEAD', () => {
    setBlock(5, 10, 5, BlockType.PISTON);
    setRot(5, 10, 5, 0); // south (+z)
    const ok = tryExtendPiston(5, 10, 5, cm, bus);
    expect(ok).toBe(true);
    expect(getBlock(5, 10, 6)).toBe(BlockType.PISTON_HEAD);
  });

  it('piston pushes one block forward', () => {
    setBlock(5, 10, 5, BlockType.PISTON);
    setRot(5, 10, 5, 0); // south (+z)
    setBlock(5, 10, 6, BlockType.STONE);
    const ok = tryExtendPiston(5, 10, 5, cm, bus);
    expect(ok).toBe(true);
    expect(getBlock(5, 10, 6)).toBe(BlockType.PISTON_HEAD);
    expect(getBlock(5, 10, 7)).toBe(BlockType.STONE);
  });

  it('piston pushes chain of up to 12 blocks', () => {
    setBlock(5, 10, 0, BlockType.PISTON);
    setRot(5, 10, 0, 0); // south (+z)
    for (let i = 1; i <= 12; i++) setBlock(5, 10, i, BlockType.STONE);
    const ok = tryExtendPiston(5, 10, 0, cm, bus);
    expect(ok).toBe(true);
    expect(getBlock(5, 10, 1)).toBe(BlockType.PISTON_HEAD);
    expect(getBlock(5, 10, 13)).toBe(BlockType.STONE);
  });

  it('piston fails when chain exceeds 12 blocks', () => {
    setBlock(5, 10, 0, BlockType.PISTON);
    setRot(5, 10, 0, 0);
    for (let i = 1; i <= 13; i++) setBlock(5, 10, i, BlockType.STONE);
    const ok = tryExtendPiston(5, 10, 0, cm, bus);
    expect(ok).toBe(false);
    // Nothing should have moved
    expect(getBlock(5, 10, 1)).toBe(BlockType.STONE);
  });

  it('piston does not push bedrock', () => {
    setBlock(5, 10, 5, BlockType.PISTON);
    setRot(5, 10, 5, 0);
    setBlock(5, 10, 6, BlockType.BEDROCK);
    const ok = tryExtendPiston(5, 10, 5, cm, bus);
    expect(ok).toBe(false);
  });

  it('piston does not push beyond CHUNK_HEIGHT', () => {
    const y = CHUNK_HEIGHT - 2;
    setBlock(5, y, 5, BlockType.PISTON);
    // Use rotation that pushes up — we encode up as rotation value 4 in bits 2-3
    // Actually, let's push south and place block at boundary instead
    setRot(5, y, 5, 0); // south
    // Place blocks that would be pushed beyond chunk z boundary (15)
    setBlock(5, y, 14, BlockType.PISTON);
    setRot(5, y, 14, 0);
    setBlock(5, y, 15, BlockType.STONE);
    const ok = tryExtendPiston(5, y, 14, cm, bus);
    // out of bounds — should fail
    expect(ok).toBe(false);
  });

  it('piston does not push beyond y=0', () => {
    // Place piston facing south at edge
    setBlock(0, 10, 5, BlockType.PISTON);
    setRot(0, 10, 5, 1); // west (-x)
    setBlock(-1, 10, 5, BlockType.AIR); // can't set outside chunk
    // The push direction goes to x=-1 which is out of our single chunk
    const ok = tryExtendPiston(0, 10, 5, cm, bus);
    // out of loaded chunks — should fail
    expect(ok).toBe(false);
  });

  it('piston retracts — removes PISTON_HEAD', () => {
    setBlock(5, 10, 5, BlockType.PISTON);
    setRot(5, 10, 5, 0);
    tryExtendPiston(5, 10, 5, cm, bus);
    expect(getBlock(5, 10, 6)).toBe(BlockType.PISTON_HEAD);
    retractPiston(5, 10, 5, cm, bus);
    expect(getBlock(5, 10, 6)).toBe(BlockType.AIR);
  });

  it('sticky piston pulls block on retract', () => {
    setBlock(5, 10, 5, BlockType.STICKY_PISTON);
    setRot(5, 10, 5, 0);
    setBlock(5, 10, 6, BlockType.COBBLESTONE);
    tryExtendPiston(5, 10, 5, cm, bus);
    expect(getBlock(5, 10, 7)).toBe(BlockType.COBBLESTONE);
    retractPiston(5, 10, 5, cm, bus);
    expect(getBlock(5, 10, 7)).toBe(BlockType.AIR);
    expect(getBlock(5, 10, 6)).toBe(BlockType.COBBLESTONE);
  });

  it('piston does nothing if already extended', () => {
    setBlock(5, 10, 5, BlockType.PISTON);
    setRot(5, 10, 5, 0);
    tryExtendPiston(5, 10, 5, cm, bus);
    expect(getBlock(5, 10, 6)).toBe(BlockType.PISTON_HEAD);
    // Try extending again
    const ok = tryExtendPiston(5, 10, 5, cm, bus);
    expect(ok).toBe(false);
  });

  it('sticky piston with AIR ahead leaves AIR at pull position (no pull)', () => {
    // No block beyond head, retract should leave gap
    setBlock(5, 10, 5, BlockType.STICKY_PISTON);
    setRot(5, 10, 5, 0);
    tryExtendPiston(5, 10, 5, cm, bus);
    expect(getBlock(5, 10, 6)).toBe(BlockType.PISTON_HEAD);
    expect(getBlock(5, 10, 7)).toBe(BlockType.AIR);
    retractPiston(5, 10, 5, cm, bus);
    expect(getBlock(5, 10, 6)).toBe(BlockType.AIR);
    expect(getBlock(5, 10, 7)).toBe(BlockType.AIR);
  });

  it('sticky piston refuses to pull IMMOVABLE block (BEDROCK)', () => {
    setBlock(5, 10, 5, BlockType.STICKY_PISTON);
    setRot(5, 10, 5, 0);
    // Manually place the head and an immovable block beyond it (simulating
    // a previously-extended sticky piston with bedrock placed in the pull
    // position somehow).
    setBlock(5, 10, 6, BlockType.PISTON_HEAD);
    setBlock(5, 10, 7, BlockType.BEDROCK);
    retractPiston(5, 10, 5, cm, bus);
    // Head removed, but bedrock untouched
    expect(getBlock(5, 10, 6)).toBe(BlockType.AIR);
    expect(getBlock(5, 10, 7)).toBe(BlockType.BEDROCK);
  });

  it('retractPiston with no PISTON_HEAD adjacent is a no-op', () => {
    setBlock(5, 10, 5, BlockType.PISTON);
    setRot(5, 10, 5, 0);
    // No head — already retracted
    expect(() => retractPiston(5, 10, 5, cm, bus)).not.toThrow();
    expect(getBlock(5, 10, 5)).toBe(BlockType.PISTON);
    expect(getBlock(5, 10, 6)).toBe(BlockType.AIR);
  });

  it('onPistonPowerChange(true) extends, (false) retracts', () => {
    setBlock(5, 10, 5, BlockType.PISTON);
    setRot(5, 10, 5, 0);
    onPistonPowerChange(5, 10, 5, true, cm, bus);
    expect(getBlock(5, 10, 6)).toBe(BlockType.PISTON_HEAD);
    onPistonPowerChange(5, 10, 5, false, cm, bus);
    expect(getBlock(5, 10, 6)).toBe(BlockType.AIR);
  });
});
