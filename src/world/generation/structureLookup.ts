/**
 * @file structureLookup.ts
 * @description Maps biome and rarity tier to a structure blueprint and its footprint size
 * @author Tomi-Tom
 */

import { Biome } from './biome';
import {
  buildWell,
  buildFarm,
  buildVillage,
  buildLumberCamp,
  buildTotem,
  buildWitchHut,
  buildRuinedPortal,
  buildBridge,
  buildLighthouse,
  type StructureBlock,
} from './structureBlueprints';
import {
  buildHamlet,
  buildOutpost,
  buildSnowVillage,
  buildGiantCactus,
  buildDesertTemple,
  buildOasis,
  buildRuin,
  buildAbandonedMine,
  buildPueblo,
  buildCairn,
  buildRefuge,
  buildMonastery,
} from './structureTemplates';
import { assembleModularStructure } from './moduleBuilder';

function pickForestA(hash: number, biome: Biome): StructureBlock[] {
  return (hash & 0x4) !== 0 ? buildWitchHut(hash) : buildLumberCamp(hash, biome);
}

function pickPlainsB(hash: number): StructureBlock[] {
  return (hash & 0x4) !== 0 ? buildLighthouse(hash) : buildFarm(hash);
}

function pickMountainB(hash: number): StructureBlock[] {
  return (hash & 0x4) !== 0 ? buildBridge(hash) : buildRefuge(hash);
}

// Pure dispatch table mapping biome → 3-tier structure blueprints. Long but
// declarative; splitting per biome would only obscure the mapping.
function getBiomeBlueprints(
  biome: Biome,
  hash: number,
): [StructureBlock[], StructureBlock[], StructureBlock[]] | null {
  switch (biome) {
    case Biome.PLAINS:
      return [buildWell(hash), pickPlainsB(hash), buildVillage(hash)];
    case Biome.FOREST:
    case Biome.BIRCH_FOREST:
    case Biome.JUNGLE:
      return [
        pickForestA(hash, biome),
        assembleModularStructure('cabin', hash),
        buildHamlet(hash, biome),
      ];
    case Biome.TAIGA:
      return [buildTotem(hash), assembleModularStructure('watchtower', hash), buildOutpost(hash)];
    case Biome.SNOW:
      return [
        assembleModularStructure('igloo', hash),
        assembleModularStructure('chalet', hash),
        buildSnowVillage(hash),
      ];
    case Biome.DESERT:
      return [buildGiantCactus(hash), buildDesertTemple(hash), buildOasis(hash)];
    case Biome.MESA:
      return [buildRuin(hash), buildAbandonedMine(hash), buildPueblo(hash)];
    case Biome.MOUNTAIN:
      return [buildCairn(hash), pickMountainB(hash), buildMonastery(hash)];
    case Biome.SWAMP:
      return [
        buildWitchHut(hash),
        assembleModularStructure('cabin', hash),
        buildHamlet(hash, biome),
      ];
    case Biome.SAVANNA:
      return [buildWell(hash), buildFarm(hash), buildVillage(hash)];
    case Biome.MUSHROOM:
    default:
      return null;
  }
}

export function getBlueprint(biome: Biome, level: 'A' | 'B' | 'C', hash: number): StructureBlock[] {
  if (level === 'A' && ((hash >>> 8) & 0xff) < 12) return buildRuinedPortal(hash);
  const bps = getBiomeBlueprints(biome, hash);
  if (!bps) return [];
  if (level === 'A') return bps[0];
  return level === 'B' ? bps[1] : bps[2];
}

export function getStructureSize(biome: Biome, level: 'A' | 'B' | 'C'): [number, number] {
  if (level === 'C') {
    if (biome === Biome.SNOW) return [28, 28];
    if (biome === Biome.DESERT) return [24, 24];
    if (biome === Biome.MESA) return [20, 20];
    if (biome === Biome.MOUNTAIN) return [24, 24];
    if (biome === Biome.FOREST || biome === Biome.BIRCH_FOREST) return [24, 24];
    if (biome === Biome.TAIGA) return [24, 24];
    return [32, 32];
  }
  if (level === 'B') {
    if (biome === Biome.DESERT) return [10, 10];
    return [8, 8];
  }
  return [5, 5];
}
