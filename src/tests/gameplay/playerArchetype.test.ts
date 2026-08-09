/**
 * Phase 2.1 adoption — verifies the Player archetype migration:
 * spawnPlayerEntity uses the registry, registry.validate confirms
 * every required component is present after spawn.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EcsWorld } from '../../core/ecs/world';
import { spawnPlayerEntity, cleanupPlayerEntity } from '../../gameplay/playerEntity';
import { archetypes, PLAYER_INVENTORY_SIZE } from '../../gameplay/archetypes';
import { transforms } from '../../gameplay/components/transform';
import { healths } from '../../gameplay/components/health';
import { hungers } from '../../gameplay/components/hunger';
import { inventories } from '../../gameplay/components/inventory';
import { playerTags } from '../../gameplay/components/playerTag';

describe('spawnPlayerEntity (via Player archetype)', () => {
  beforeEach(() => {
    transforms.clear();
    healths.clear();
    hungers.clear();
    inventories.clear();
    playerTags.clear();
  });

  it('attaches every component the Player archetype declares', () => {
    const ecs = new EcsWorld();
    const e = spawnPlayerEntity(ecs);
    expect(archetypes.validate(e, 'Player')).toBe(true);
  });

  it('initializes vital stats to expected defaults', () => {
    const ecs = new EcsWorld();
    const e = spawnPlayerEntity(ecs);
    expect(healths.get(e)?.current).toBe(20);
    expect(hungers.get(e)?.food).toBe(20);
    expect(inventories.get(e)?.size).toBe(PLAYER_INVENTORY_SIZE);
    expect(inventories.get(e)?.slots).toHaveLength(PLAYER_INVENTORY_SIZE);
  });

  it('overrides creative flag from constructor argument', () => {
    const ecs = new EcsWorld();
    const survival = spawnPlayerEntity(ecs, false);
    const creative = spawnPlayerEntity(ecs, true);
    expect(playerTags.get(survival)?.creative).toBe(false);
    expect(playerTags.get(creative)?.creative).toBe(true);
  });

  it('cleanupPlayerEntity drops every component', () => {
    const ecs = new EcsWorld();
    const e = spawnPlayerEntity(ecs);
    cleanupPlayerEntity(ecs, e);
    expect(transforms.has(e)).toBe(false);
    expect(healths.has(e)).toBe(false);
    expect(playerTags.has(e)).toBe(false);
  });
});
