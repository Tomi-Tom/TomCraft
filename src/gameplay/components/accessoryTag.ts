/**
 * @file accessoryTag.ts
 * @description Accessory component store: cosmetic hat and held-item type unions for mobs
 * @author Tomi-Tom
 */

import { ComponentStore } from '../../core/ecs/component';

export type HatType =
  | 'top_hat'
  | 'bandana'
  | 'broken_crown'
  | 'metal_helmet'
  | 'hood'
  | 'pirate_hat'
  | 'bucket_hat'
  | 'tnt_cap'
  | 'party_hat'
  | 'bow_tie_head'
  | 'beret'
  | 'cowboy_hat'
  | 'flower_bell'
  | 'sombrero'
  | 'chef_hat'
  | 'gold_crown'
  | 'beanie'
  | 'flower_band'
  | 'bow'
  | 'mini_top_hat'
  | 'bowler'
  | 'magician_hat'
  | 'flower'
  | 'robin_hood'
  | 'scarf'
  | 'spike_collar'
  | 'viking_helmet'
  | 'ranger_hat'
  | 'flower_crown'
  | 'fez'
  | 'purple_top_hat'
  | 'mini_crown'
  | 'king_crown'
  | 'lilypad'
  | 'straw_hat'
  | 'sunglasses'
  | 'aviator_helmet'
  | 'wizard_hat'
  | 'halo'
  | 'crown'
  | 'ivy_moss'
  | 'stone_helmet'
  | 'bubble'
  | 'cobra_hood'
  | 'mini_beret'
  | 'extra_mushroom'
  | 'sleep_cap'
  | 'monocle'
  | 'glasses'
  | 'pulled_down_hat'
  | 'scarf_wrap';

export type HeldItemType =
  | 'dirt_block'
  | 'flower_wilted'
  | 'severed_arm'
  | 'bow_weapon'
  | 'bone'
  | 'rusty_sword'
  | 'tnt'
  | 'random_block'
  | 'flower_held'
  | 'rock'
  | 'stick'
  | 'fish_held'
  | 'honey_pot'
  | 'berry'
  | 'stolen_item'
  | 'fly_in_mouth';

export interface AccessoryTag {
  hat: HatType | null;
  heldItem: HeldItemType | null;
}

export const accessoryTags = new ComponentStore<AccessoryTag>();
