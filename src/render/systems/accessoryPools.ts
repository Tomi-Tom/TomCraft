/**
 * @file accessoryPools.ts
 * @description Species and personality hat/held-item pools with randomized per-mob accessory rolling
 * @author Tomi-Tom
 */

import type { MobType, Personality } from '../../gameplay/components/mobTag';
import type { HatType, HeldItemType } from '../../gameplay/components/accessoryTag';

// ── accessory pools ──────────────────────────────────────────────────

export const SPECIES_HAT_POOLS: Partial<Record<MobType, HatType[]>> = {
  zombie: ['top_hat', 'bandana', 'broken_crown'],
  skeleton: ['metal_helmet', 'hood', 'pirate_hat'],
  creeper: ['bucket_hat', 'tnt_cap', 'party_hat'],
  spider: ['bow_tie_head', 'beret'],
  cow: ['cowboy_hat', 'flower_bell', 'sombrero'],
  pig: ['chef_hat', 'gold_crown', 'beanie'],
  sheep: ['beret', 'flower_band', 'bow'],
  chicken: ['mini_top_hat', 'bandana', 'bowler'],
  rabbit: ['magician_hat', 'bow_tie_head', 'flower'],
  fox: ['robin_hood', 'scarf', 'beret'],
  wolf: ['spike_collar', 'bandana', 'viking_helmet'],
  bear: ['ranger_hat', 'flower_crown', 'fez'],
  enderman: ['crown', 'purple_top_hat'],
  slime: ['party_hat', 'mini_crown'],
  bat: ['mini_top_hat', 'bow_tie_head'],
  frog: ['king_crown', 'lilypad', 'bowler'],
  turtle: ['straw_hat', 'sunglasses', 'flower'],
  bee: ['flower_crown', 'aviator_helmet'],
  ghost: ['wizard_hat', 'halo', 'crown'],
  golem: ['ivy_moss', 'stone_helmet'],
  fish: ['mini_crown', 'bubble'],
  snake: ['cobra_hood', 'fez'],
  bird: ['mini_beret', 'bow'],
  mushroom: ['extra_mushroom', 'flower_crown'],
  // Passive animals (P4-1: #448-#499)
  horse: ['cowboy_hat', 'straw_hat', 'flower_band'],
  llama: ['sombrero', 'beret', 'scarf'],
  cat: ['mini_top_hat', 'flower_crown', 'bow', 'flower'],
};

export const PERSONALITY_HAT_POOLS: Record<Personality, HatType[]> = {
  aggressive: ['metal_helmet', 'viking_helmet', 'spike_collar'],
  lazy: ['sleep_cap'],
  curious: ['monocle', 'glasses'],
  timid: ['pulled_down_hat', 'scarf_wrap'],
  social: ['bow_tie_head', 'flower', 'party_hat'],
};

export const SPECIES_ITEM_POOLS: Partial<Record<MobType, HeldItemType[]>> = {
  zombie: ['dirt_block', 'flower_wilted', 'severed_arm'],
  skeleton: ['bow_weapon', 'bone', 'rusty_sword'],
  creeper: ['tnt'],
  enderman: ['random_block'],
  golem: ['flower_held', 'rock'],
  wolf: ['bone', 'stick'],
  bear: ['fish_held', 'honey_pot'],
  fox: ['berry', 'stolen_item'],
  frog: ['fly_in_mouth'],
};

// ── accessory rolling ────────────────────────────────────────────────

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function rollAccessories(
  mobType: MobType,
  personality: Personality,
): { hat: HatType | null; heldItem: HeldItemType | null } {
  let hat: HatType | null = null;
  let heldItem: HeldItemType | null = null;

  // 40% chance for a hat
  if (Math.random() < 0.4) {
    // 60% species pool, 40% personality pool
    if (Math.random() < 0.6) {
      const pool = SPECIES_HAT_POOLS[mobType];
      if (pool && pool.length > 0) {
        hat = pick(pool);
      }
    } else {
      const pool = PERSONALITY_HAT_POOLS[personality];
      if (pool && pool.length > 0) {
        hat = pick(pool);
      }
    }
    // lazy 50% nullify
    if (hat && Math.random() < 0.5) {
      hat = null;
    }
  }

  // 30% chance for a held item
  if (Math.random() < 0.3) {
    const pool = SPECIES_ITEM_POOLS[mobType];
    if (pool && pool.length > 0) {
      heldItem = pick(pool);
    }
  }

  return { hat, heldItem };
}
