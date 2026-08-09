/**
 * @file heldItemBuilder.ts
 * @description Box-primitive models for every mob held item, with a magenta fallback for unknown types
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import type { HeldItemType } from '../../gameplay/components/accessoryTag';
import { box, group } from './hatBuilder';

function buildNatureItem(t: HeldItemType): THREE.Group | null {
  switch (t) {
    case 'dirt_block':
      return group(
        box(0.18, 0.18, 0.18, 0x8b6914, 0, 0, 0),
        box(0.19, 0.04, 0.19, 0x44aa33, 0, 0.1, 0),
      );
    case 'flower_wilted':
      return group(
        box(0.03, 0.2, 0.03, 0x556622, 0, 0.1, 0),
        box(0.1, 0.06, 0.06, 0x886644, 0.02, 0.22, 0),
      );
    case 'flower_held':
      return group(
        box(0.03, 0.22, 0.03, 0x33aa33, 0, 0.11, 0),
        box(0.12, 0.06, 0.06, 0xff6699, 0, 0.25, 0),
        box(0.06, 0.06, 0.12, 0xff6699, 0, 0.25, 0),
        box(0.04, 0.04, 0.04, 0xffcc00, 0, 0.25, 0),
      );
    case 'rock':
      return group(
        box(0.16, 0.12, 0.14, 0x888888, 0, 0.06, 0),
        box(0.1, 0.08, 0.1, 0x999999, 0.02, 0.14, 0),
      );
    case 'stick':
      return group(box(0.04, 0.3, 0.04, 0x8b6914, 0, 0.15, 0));
    case 'berry':
      return group(
        box(0.1, 0.1, 0.1, 0xcc2244, 0, 0.05, 0),
        box(0.04, 0.06, 0.04, 0x33aa33, 0, 0.12, 0),
      );
    default:
      return null;
  }
}

function buildWeaponItem(t: HeldItemType): THREE.Group | null {
  switch (t) {
    case 'bow_weapon':
      return group(
        box(0.03, 0.35, 0.03, 0x8b6914, 0, 0.175, 0),
        box(0.01, 0.3, 0.01, 0xdddddd, 0.03, 0.175, 0),
      );
    case 'bone':
      return group(
        box(0.04, 0.25, 0.04, 0xeeeecc, 0, 0.125, 0),
        box(0.08, 0.04, 0.06, 0xeeeecc, 0, 0.25, 0),
        box(0.08, 0.04, 0.06, 0xeeeecc, 0, 0, 0),
      );
    case 'rusty_sword':
      return group(
        box(0.04, 0.28, 0.04, 0x996644, 0, 0.24, 0),
        box(0.12, 0.04, 0.04, 0x664422, 0, 0.08, 0),
        box(0.05, 0.1, 0.05, 0x553311, 0, 0.02, 0),
      );
    case 'tnt':
      return group(
        box(0.2, 0.2, 0.2, 0xcc3333, 0, 0.1, 0),
        box(0.22, 0.04, 0.22, 0xffffff, 0, 0.1, 0),
        box(0.03, 0.08, 0.03, 0x333333, 0, 0.24, 0),
      );
    default:
      return null;
  }
}

function buildMiscItem(t: HeldItemType): THREE.Group | null {
  switch (t) {
    case 'severed_arm':
      return group(
        box(0.08, 0.25, 0.08, 0x558844, 0, 0.125, 0),
        box(0.1, 0.04, 0.1, 0x558844, 0, 0, 0),
      );
    case 'random_block':
      return group(box(0.2, 0.2, 0.2, 0x66aacc, 0, 0.1, 0));
    case 'fish_held':
      return group(
        box(0.06, 0.12, 0.18, 0x6699aa, 0, 0.06, 0),
        box(0.02, 0.1, 0.08, 0x6699aa, 0, 0.06, -0.12),
      );
    case 'honey_pot':
      return group(
        box(0.16, 0.16, 0.16, 0xcc8833, 0, 0.08, 0),
        box(0.1, 0.04, 0.1, 0x886622, 0, 0.18, 0),
        box(0.18, 0.02, 0.18, 0xffaa00, 0, 0.06, 0),
      );
    case 'stolen_item':
      return group(
        box(0.14, 0.14, 0.14, 0xddcc88, 0, 0.07, 0),
        box(0.16, 0.02, 0.16, 0xaa9966, 0, 0.0, 0),
      );
    case 'fly_in_mouth':
      return group(
        box(0.04, 0.04, 0.04, 0x222222, 0, 0.02, 0),
        box(0.06, 0.01, 0.03, 0x88888866, -0.04, 0.03, 0),
        box(0.06, 0.01, 0.03, 0x88888866, 0.04, 0.03, 0),
      );
    default:
      return null;
  }
}

export function buildHeldItem(itemType: HeldItemType): THREE.Group {
  return (
    buildNatureItem(itemType) ??
    buildWeaponItem(itemType) ??
    buildMiscItem(itemType) ??
    (void (itemType as never), group(box(0.15, 0.15, 0.15, 0xff00ff, 0, 0.075, 0)))
  );
}
