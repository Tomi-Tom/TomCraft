/**
 * Phase 7.A — coverage for src/audio/soundMappings.ts.
 *
 * Pure block→material lookups + asset path builders. The asset paths
 * are the contract between the build (which resolves /assets/sounds/…)
 * and runtime; if range() ever changes its inclusive/exclusive bounds
 * or a counts entry shifts, every step/dig sound silently 404s.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  blockToMaterial,
  materialPitch,
  digPaths,
  stepPaths,
  GLASS_PATHS,
  HIT_PATHS,
  EXPLODE_PATHS,
  SWEEP_PATHS,
  MOB_SOUND_MAP,
} from '../../audio/soundMappings';
import { BASE } from '../../audio/audioEngine';
import { BlockType } from '../../world/block/blockType';

describe('blockToMaterial — block → walking surface mapping', () => {
  it('maps natural surfaces to grass', () => {
    expect(blockToMaterial(BlockType.GRASS)).toBe('grass');
    expect(blockToMaterial(BlockType.DIRT)).toBe('grass');
    expect(blockToMaterial(BlockType.PODZOL)).toBe('grass');
    expect(blockToMaterial(BlockType.FARMLAND)).toBe('grass');
  });

  it('maps every ore/stone variant to stone', () => {
    for (const b of [
      BlockType.STONE,
      BlockType.COBBLESTONE,
      BlockType.STONE_BRICKS,
      BlockType.OBSIDIAN,
      BlockType.COAL_ORE,
      BlockType.IRON_ORE,
      BlockType.GOLD_ORE,
      BlockType.DIAMOND_ORE,
      BlockType.BEDROCK,
      BlockType.LANTERN,
    ]) {
      expect(blockToMaterial(b)).toBe('stone');
    }
  });

  it('maps wood logs and planks to wood', () => {
    for (const b of [
      BlockType.WOOD_OAK,
      BlockType.WOOD_BIRCH,
      BlockType.WOOD_SPRUCE,
      BlockType.PLANKS_OAK,
      BlockType.PLANKS_BIRCH,
      BlockType.PLANKS_SPRUCE,
      BlockType.CRAFTING_TABLE,
      BlockType.FENCE,
      BlockType.LADDER,
    ]) {
      expect(blockToMaterial(b)).toBe('wood');
    }
  });

  it('maps leaves and flowers to wet_grass', () => {
    for (const b of [
      BlockType.LEAVES_OAK,
      BlockType.LEAVES_BIRCH,
      BlockType.LEAVES_SPRUCE,
      BlockType.TALL_GRASS,
      BlockType.FERN,
      BlockType.FLOWER_RED,
      BlockType.POPPY,
      BlockType.DANDELION,
    ]) {
      expect(blockToMaterial(b)).toBe('wet_grass');
    }
  });

  it('falls back to stone for unknown blocks (e.g. AIR)', () => {
    expect(blockToMaterial(BlockType.AIR)).toBe('stone');
    expect(blockToMaterial(BlockType.WATER)).toBe('stone');
  });

  it('GLASS / WOOL get their dedicated materials', () => {
    expect(blockToMaterial(BlockType.GLASS)).toBe('glass');
    expect(blockToMaterial(BlockType.WOOL)).toBe('cloth');
  });
});

describe('materialPitch — per-material playback pitch', () => {
  it('returns the configured pitch for known materials', () => {
    expect(materialPitch('stone')).toBe(0.85);
    expect(materialPitch('glass')).toBe(1.3);
    expect(materialPitch('wood')).toBe(1.1);
    expect(materialPitch('sand')).toBe(0.95);
  });

  it('falls back to 1.0 for materials without an entry (grass, snow, cloth, …)', () => {
    expect(materialPitch('grass')).toBe(1.0);
    expect(materialPitch('snow')).toBe(1.0);
    expect(materialPitch('cloth')).toBe(1.0);
    expect(materialPitch('wet_grass')).toBe(1.0);
    expect(materialPitch('gravel')).toBe(1.0);
  });
});

describe('digPaths / stepPaths — asset URL builders', () => {
  it('digPaths emits exactly 4 URLs starting at index 1', () => {
    const paths = digPaths('stone');
    expect(paths.length).toBe(4);
    expect(paths[0]).toBe(`${BASE}/dig/stone1.ogg`);
    expect(paths[3]).toBe(`${BASE}/dig/stone4.ogg`);
  });

  it('stepPaths returns the per-material count from the table', () => {
    expect(stepPaths('grass').length).toBe(6);
    expect(stepPaths('stone').length).toBe(6);
    expect(stepPaths('wood').length).toBe(6);
    expect(stepPaths('gravel').length).toBe(4);
    expect(stepPaths('sand').length).toBe(5);
    expect(stepPaths('snow').length).toBe(4);
    expect(stepPaths('cloth').length).toBe(4);
    expect(stepPaths('wet_grass').length).toBe(6);
    expect(stepPaths('ladder').length).toBe(5);
  });

  it('stepPaths defaults to 4 for materials not in the table', () => {
    expect(stepPaths('glass').length).toBe(4);
    expect(stepPaths('mystery').length).toBe(4);
  });

  it('every step path is rooted under the BASE constant', () => {
    for (const p of stepPaths('grass')) {
      expect(p.startsWith(`${BASE}/step/`)).toBe(true);
      expect(p.endsWith('.ogg')).toBe(true);
    }
  });
});

describe('global path constants', () => {
  it('GLASS / HIT / EXPLODE / SWEEP have stable counts', () => {
    expect(GLASS_PATHS.length).toBe(3);
    expect(HIT_PATHS.length).toBe(3);
    expect(EXPLODE_PATHS.length).toBe(4);
    expect(SWEEP_PATHS.length).toBe(4);
  });

  it('paths are .ogg under the BASE prefix', () => {
    for (const p of [...GLASS_PATHS, ...HIT_PATHS, ...EXPLODE_PATHS, ...SWEEP_PATHS]) {
      expect(p.startsWith(BASE)).toBe(true);
      expect(p.endsWith('.ogg')).toBe(true);
    }
  });
});

describe('MOB_SOUND_MAP', () => {
  it('every entry has at least an idle track list', () => {
    for (const [mob, sounds] of Object.entries(MOB_SOUND_MAP)) {
      if (!sounds) continue;
      expect(sounds.idle, `${mob} idle`).toBeDefined();
      expect(sounds.idle?.length ?? 0).toBeGreaterThan(0);
    }
  });

  it('cow has 4 idle and 3 hurt tracks', () => {
    expect(MOB_SOUND_MAP.cow?.idle?.length).toBe(4);
    expect(MOB_SOUND_MAP.cow?.hurt?.length).toBe(3);
  });

  it('every track URL is a properly formed .ogg under BASE', () => {
    for (const sounds of Object.values(MOB_SOUND_MAP)) {
      if (!sounds) continue;
      for (const list of [sounds.idle, sounds.hurt, sounds.death]) {
        if (!list) continue;
        for (const url of list) {
          expect(url.startsWith(`${BASE}/mob/`)).toBe(true);
          expect(url.endsWith('.ogg')).toBe(true);
        }
      }
    }
  });
});
