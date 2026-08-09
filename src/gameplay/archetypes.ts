/**
 * Project-wide archetype definitions — Phase 2.1 adoption.
 *
 * Each archetype declares which components an entity of that type must have
 * and how to initialize them. Spawn factories (playerEntity, mob spawn, ...)
 * delegate to the registry instead of manually touching every store.
 *
 * @author Tomi-Tom
 */

import { ComponentRegistry, defineArchetype } from '../core/ecs/componentRegistry';
import type { ComponentSpec } from '../core/ecs/componentRegistry';
import { PLAYER_WIDTH, PLAYER_HEIGHT } from '../core/utils/constants';
import { transforms } from './components/transform';
import { velocities } from './components/velocity';
import { colliders } from './components/collider';
import { healths } from './components/health';
import { inventories } from './components/inventory';
import { hungers } from './components/hunger';
import { playerTags } from './components/playerTag';
import { armorSlots } from './components/armor';
import { experiences } from './components/experience';

export const PLAYER_INVENTORY_SIZE = 36;

/** Concrete archetype name → components for the Player. */
export const PlayerArchetype = defineArchetype('Player', {
  transform: {
    store: transforms,
    init: () => ({ x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 }),
  } as ComponentSpec<unknown>,
  velocity: {
    store: velocities,
    init: () => ({ dx: 0, dy: 0, dz: 0 }),
  } as ComponentSpec<unknown>,
  collider: {
    store: colliders,
    init: () => ({ width: PLAYER_WIDTH, height: PLAYER_HEIGHT, depth: PLAYER_WIDTH }),
  } as ComponentSpec<unknown>,
  health: {
    store: healths,
    init: () => ({ current: 20, max: 20, iframeCooldown: 0 }),
  } as ComponentSpec<unknown>,
  inventory: {
    store: inventories,
    init: () => ({
      slots: new Array(PLAYER_INVENTORY_SIZE).fill(null) as null[],
      size: PLAYER_INVENTORY_SIZE,
    }),
  } as ComponentSpec<unknown>,
  hunger: {
    store: hungers,
    init: () => ({ food: 20, saturation: 5, exhaustion: 0, tickTimer: 0 }),
  } as ComponentSpec<unknown>,
  armor: {
    store: armorSlots,
    init: () => ({ helmet: null, chestplate: null, leggings: null, boots: null }),
  } as ComponentSpec<unknown>,
  experience: {
    store: experiences,
    init: () => ({ xp: 0, level: 0 }),
  } as ComponentSpec<unknown>,
  playerTag: {
    store: playerTags,
    init: () => ({ creative: false }),
  } as ComponentSpec<unknown>,
});

/** Process-wide archetype registry. Modules wanting to spawn or validate
 *  Player entities should import from here rather than re-defining the
 *  archetype. */
export const archetypes = new ComponentRegistry();
archetypes.register(PlayerArchetype);
