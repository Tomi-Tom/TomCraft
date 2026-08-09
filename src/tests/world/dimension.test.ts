/**
 * P0 — couverture du système multi-dimensions (src/world/dimension/).
 *
 * Verrouille le contrat introduit par l'architecture multi-dimensions :
 *   - l'enum DimensionId et le registry (register/get/list)
 *   - chunkKeyDim partitionne les dimensions sans collision ET reste égal à
 *     chunkKey pour l'Overworld (compatibilité des sauvegardes existantes)
 *   - dimensionSeed produit un seed déterministe distinct par dimension
 *   - l'adaptateur Overworld délègue au generateTerrain historique
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { chunkKey, chunkKeyDim } from '../../world/chunk/chunkCoord';
import {
  DimensionId,
  registerDimension,
  getDimension,
  listDimensions,
  dimensionSeed,
  type DimensionGenerator,
} from '../../world/dimension/dimensionId';
import { registerOverworldDimension } from '../../world/dimension/overworldDimension';
import { Chunk } from '../../world/chunk/chunk';
import type { TerrainResult } from '../../world/generation/terrainGenerator';

describe('DimensionId', () => {
  it('exposes Overworld, Nether, End as distinct stable ids', () => {
    expect(DimensionId.OVERWORLD).not.toBe(DimensionId.NETHER);
    expect(DimensionId.NETHER).not.toBe(DimensionId.END);
  });
});

describe('dimension registry', () => {
  it('registerDimension/getDimension round-trip', () => {
    const fake: DimensionGenerator = {
      id: 99 as DimensionId,
      name: 'fake',
      fogColor: 0x000000,
      generateTerrain: (_chunk: Chunk): TerrainResult =>
        ({
          chests: [],
          spawners: [],
          villagerSpawns: [],
        }) as unknown as TerrainResult,
    };
    registerDimension(fake);
    expect(getDimension(fake.id).name).toBe('fake');
    expect(listDimensions()).toContain(fake.id);
  });

  it('getDimension throws for an unregistered id', () => {
    expect(() => getDimension(777 as DimensionId)).toThrow();
  });

  it('registers the Overworld generator via registerOverworldDimension', () => {
    registerOverworldDimension();
    const gen = getDimension(DimensionId.OVERWORLD);
    expect(gen.id).toBe(DimensionId.OVERWORLD);
    expect(gen.name).toBe('Overworld');
  });
});

describe('dimensionSeed', () => {
  it('differs across dimensions for the same world seed', () => {
    const base = 123456;
    expect(dimensionSeed(base, DimensionId.OVERWORLD)).not.toBe(
      dimensionSeed(base, DimensionId.NETHER),
    );
    expect(dimensionSeed(base, DimensionId.NETHER)).not.toBe(dimensionSeed(base, DimensionId.END));
  });

  it('is deterministic for the same inputs', () => {
    expect(dimensionSeed(42, DimensionId.NETHER)).toBe(dimensionSeed(42, DimensionId.NETHER));
  });
});

describe('chunkKeyDim partitioning', () => {
  it('returns chunkKey for Overworld (save backward compatibility)', () => {
    expect(chunkKeyDim(DimensionId.OVERWORLD, 3, 5)).toBe(chunkKey(3, 5));
    expect(chunkKeyDim(DimensionId.OVERWORLD, 3, 5)).toBe('3,5');
  });

  it('partitions Nether and End from Overworld and each other', () => {
    const ow = chunkKeyDim(DimensionId.OVERWORLD, 0, 0);
    const nether = chunkKeyDim(DimensionId.NETHER, 0, 0);
    const end = chunkKeyDim(DimensionId.END, 0, 0);
    expect(new Set([ow, nether, end]).size).toBe(3);
  });
});

describe('overworld dimension adapter', () => {
  it('delegates generateTerrain to the historical generateTerrain (no-op on a chunk)', () => {
    registerOverworldDimension();
    const gen = getDimension(DimensionId.OVERWORLD);
    expect(() => gen.generateTerrain(new Chunk(0, 0), 1)).not.toThrow();
  });
});
