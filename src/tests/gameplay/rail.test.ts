/**
 * @file rail.test.ts
 * @description Tests rail auto-orientation (straight, curve, slope), powered rails and neighbor re-orientation
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { worldToLocal } from '../../world/chunk/chunkCoord';
import { getRedstoneSignal } from '../../world/block/blockMeta';
import { orientRail, isRailBlock, RailShape } from '../../gameplay/systems/railSystem';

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
  const getShape = (wx: number, wy: number, wz: number) => {
    return getRedstoneSignal(chunk, worldToLocal(wx), wy, worldToLocal(wz));
  };
  return { cm, bus, chunk, setBlock, getBlock, getShape };
}

describe('RailSystem', () => {
  let cm: ChunkManager;
  let setBlock: (x: number, y: number, z: number, t: BlockType) => void;
  let getShape: (x: number, y: number, z: number) => number;

  beforeEach(() => {
    const w = createTestWorld();
    cm = w.cm;
    setBlock = w.setBlock;
    getShape = w.getShape;
  });

  it('single rail defaults to NS orientation', () => {
    setBlock(5, 10, 5, BlockType.RAIL);
    orientRail(5, 10, 5, cm);
    expect(getShape(5, 10, 5)).toBe(RailShape.NS);
  });

  it('rail with NS neighbors stays NS', () => {
    setBlock(5, 10, 4, BlockType.RAIL);
    setBlock(5, 10, 5, BlockType.RAIL);
    setBlock(5, 10, 6, BlockType.RAIL);
    orientRail(5, 10, 5, cm);
    expect(getShape(5, 10, 5)).toBe(RailShape.NS);
  });

  it('rail with EW neighbors becomes EW', () => {
    setBlock(4, 10, 5, BlockType.RAIL);
    setBlock(5, 10, 5, BlockType.RAIL);
    setBlock(6, 10, 5, BlockType.RAIL);
    orientRail(5, 10, 5, cm);
    expect(getShape(5, 10, 5)).toBe(RailShape.EW);
  });

  it('rail with N and E neighbors creates NE curve', () => {
    setBlock(5, 10, 4, BlockType.RAIL); // north (-z)
    setBlock(5, 10, 5, BlockType.RAIL);
    setBlock(6, 10, 5, BlockType.RAIL); // east (+x)
    orientRail(5, 10, 5, cm);
    expect(getShape(5, 10, 5)).toBe(RailShape.CURVE_NE);
  });

  it('rail with S and W neighbors creates SW curve', () => {
    setBlock(5, 10, 6, BlockType.RAIL); // south (+z)
    setBlock(5, 10, 5, BlockType.RAIL);
    setBlock(4, 10, 5, BlockType.RAIL); // west (-x)
    orientRail(5, 10, 5, cm);
    expect(getShape(5, 10, 5)).toBe(RailShape.CURVE_SW);
  });

  it('rail with block below on one side creates slope', () => {
    // Rail at y=10, neighbor rail at y=11 to the north — slope going up north
    setBlock(5, 10, 5, BlockType.RAIL);
    setBlock(5, 10, 4, BlockType.STONE); // solid block north at same level
    setBlock(5, 11, 4, BlockType.RAIL); // rail on top of that block
    orientRail(5, 10, 5, cm);
    expect(getShape(5, 10, 5)).toBe(RailShape.SLOPE_N);
  });

  it('powered rail responds to redstone signal', () => {
    setBlock(5, 10, 5, BlockType.POWERED_RAIL_ON);
    orientRail(5, 10, 5, cm);
    expect(getShape(5, 10, 5)).toBe(RailShape.NS);
  });

  it('isRailBlock identifies rail types', () => {
    expect(isRailBlock(BlockType.RAIL)).toBe(true);
    expect(isRailBlock(BlockType.POWERED_RAIL)).toBe(true);
    expect(isRailBlock(BlockType.POWERED_RAIL_ON)).toBe(true);
    expect(isRailBlock(BlockType.STONE)).toBe(false);
  });

  it('re-orients adjacent rails when a rail is placed', () => {
    // Place east-west line first
    setBlock(4, 10, 5, BlockType.RAIL);
    setBlock(5, 10, 5, BlockType.RAIL);
    orientRail(4, 10, 5, cm);
    orientRail(5, 10, 5, cm);
    expect(getShape(5, 10, 5)).toBe(RailShape.EW);
    // Now place a rail to the south — the center rail should curve
    setBlock(5, 10, 6, BlockType.RAIL);
    orientRail(5, 10, 6, cm); // this also re-orients neighbors
    expect(getShape(5, 10, 5)).toBe(RailShape.CURVE_SW);
  });
});
