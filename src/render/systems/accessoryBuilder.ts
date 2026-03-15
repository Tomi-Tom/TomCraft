import * as THREE from 'three';
import type { MobType, Personality } from '../../gameplay/components/mobTag';
import type { HatType, HeldItemType } from '../../gameplay/components/accessoryTag';

// ── helpers ──────────────────────────────────────────────────────────

function box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshLambertMaterial({ color });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function group(...meshes: THREE.Mesh[]): THREE.Group {
  const g = new THREE.Group();
  for (const m of meshes) g.add(m);
  return g;
}

// ── hat builder ──────────────────────────────────────────────────────

export function buildHat(hatType: HatType): THREE.Group {
  switch (hatType) {
    // ─ top_hat ─
    case 'top_hat':
      return group(
        box(0.5, 0.05, 0.5, 0x111111, 0, 0, 0), // brim
        box(0.3, 0.4, 0.3, 0x111111, 0, 0.225, 0), // cylinder
        box(0.32, 0.02, 0.32, 0x333333, 0, 0.43, 0), // band
      );

    // ─ bandana ─
    case 'bandana':
      return group(
        box(0.45, 0.08, 0.45, 0xcc2222, 0, 0, 0),
        box(0.12, 0.15, 0.04, 0xcc2222, -0.2, -0.05, -0.2), // tail
      );

    // ─ broken_crown ─
    case 'broken_crown':
      return group(
        box(0.42, 0.06, 0.42, 0xbfa022, 0, 0, 0),
        box(0.06, 0.1, 0.06, 0xbfa022, -0.14, 0.08, 0),
        box(0.06, 0.14, 0.06, 0xbfa022, 0.14, 0.1, 0),
        box(0.06, 0.07, 0.06, 0xbfa022, 0, 0.065, 0.14),
      );

    // ─ metal_helmet ─
    case 'metal_helmet':
      return group(
        box(0.5, 0.25, 0.5, 0x888888, 0, 0.125, 0),
        box(0.52, 0.04, 0.2, 0x666666, 0, 0.02, 0.16), // visor
        box(0.08, 0.12, 0.52, 0x999999, 0, 0.31, 0), // crest
      );

    // ─ hood ─
    case 'hood':
      return group(
        box(0.48, 0.3, 0.48, 0x333333, 0, 0.15, 0),
        box(0.44, 0.15, 0.1, 0x333333, 0, 0.0, -0.25), // drape
      );

    // ─ pirate_hat ─
    case 'pirate_hat':
      return group(
        box(0.55, 0.05, 0.55, 0x222222, 0, 0, 0),
        box(0.2, 0.25, 0.35, 0x222222, -0.12, 0.15, 0),
        box(0.2, 0.25, 0.35, 0x222222, 0.12, 0.15, 0),
        box(0.08, 0.08, 0.08, 0xffffff, 0, 0.2, 0.18), // skull emblem
      );

    // ─ bucket_hat ─
    case 'bucket_hat':
      return group(
        box(0.55, 0.04, 0.55, 0x88aa66, 0, 0, 0),
        box(0.35, 0.2, 0.35, 0x88aa66, 0, 0.12, 0),
      );

    // ─ tnt_cap ─
    case 'tnt_cap':
      return group(
        box(0.35, 0.2, 0.35, 0xcc3333, 0, 0.1, 0),
        box(0.37, 0.03, 0.37, 0xffffff, 0, 0.12, 0), // label stripe
        box(0.05, 0.1, 0.05, 0x333333, 0, 0.25, 0), // fuse
      );

    // ─ party_hat ─
    case 'party_hat':
      return group(
        box(0.35, 0.02, 0.35, 0xff66aa, 0, 0, 0),
        box(0.25, 0.15, 0.25, 0xff66aa, 0, 0.085, 0),
        box(0.15, 0.12, 0.15, 0xff66aa, 0, 0.22, 0),
        box(0.06, 0.06, 0.06, 0xffff00, 0, 0.32, 0), // pom
      );

    // ─ bow_tie_head ─
    case 'bow_tie_head':
      return group(
        box(0.22, 0.1, 0.06, 0xcc2222, -0.08, 0, 0),
        box(0.22, 0.1, 0.06, 0xcc2222, 0.08, 0, 0),
        box(0.06, 0.06, 0.06, 0xaa1111, 0, 0, 0),
      );

    // ─ beret ─
    case 'beret':
      return group(
        box(0.42, 0.1, 0.42, 0x882244, 0, 0.05, 0),
        box(0.35, 0.08, 0.35, 0x882244, 0.04, 0.12, 0.02),
        box(0.04, 0.04, 0.04, 0x882244, 0.04, 0.17, 0.02), // nub
      );

    // ─ cowboy_hat ─
    case 'cowboy_hat':
      return group(
        box(0.6, 0.04, 0.6, 0x8b6914, 0, 0, 0),
        box(0.3, 0.2, 0.3, 0x8b6914, 0, 0.12, 0),
        box(0.32, 0.03, 0.32, 0x664400, 0, 0.06, 0), // band
      );

    // ─ flower_bell ─
    case 'flower_bell':
      return group(
        box(0.06, 0.15, 0.06, 0x33aa33, 0, 0.075, 0), // stem
        box(0.14, 0.08, 0.14, 0xffcc00, 0, 0.19, 0), // bell
        box(0.04, 0.04, 0.04, 0xff8800, 0, 0.24, 0), // pistil
      );

    // ─ sombrero ─
    case 'sombrero':
      return group(
        box(0.7, 0.04, 0.7, 0xddaa44, 0, 0, 0),
        box(0.3, 0.22, 0.3, 0xddaa44, 0, 0.13, 0),
        box(0.72, 0.02, 0.72, 0xcc3333, 0, 0.02, 0), // trim
        box(0.32, 0.02, 0.32, 0x33cc33, 0, 0.24, 0), // band
      );

    // ─ chef_hat ─
    case 'chef_hat':
      return group(
        box(0.4, 0.06, 0.4, 0xffffff, 0, 0.03, 0),
        box(0.35, 0.3, 0.35, 0xffffff, 0, 0.21, 0),
        box(0.37, 0.04, 0.37, 0xffffff, 0, 0.38, 0), // puff top
      );

    // ─ gold_crown ─
    case 'gold_crown':
      return group(
        box(0.42, 0.08, 0.42, 0xffd700, 0, 0.04, 0),
        box(0.06, 0.12, 0.06, 0xffd700, -0.14, 0.14, 0),
        box(0.06, 0.15, 0.06, 0xffd700, 0, 0.155, 0),
        box(0.06, 0.12, 0.06, 0xffd700, 0.14, 0.14, 0),
        box(0.04, 0.04, 0.04, 0xff0000, 0, 0.08, 0.21), // jewel
      );

    // ─ beanie ─
    case 'beanie':
      return group(
        box(0.42, 0.18, 0.42, 0x3366cc, 0, 0.09, 0),
        box(0.44, 0.03, 0.44, 0xcc3333, 0, 0.0, 0), // rim stripe
        box(0.06, 0.06, 0.06, 0xffff00, 0, 0.22, 0), // pom
      );

    // ─ flower_band ─
    case 'flower_band':
      return group(
        box(0.44, 0.04, 0.44, 0x33aa33, 0, 0.02, 0),
        box(0.08, 0.06, 0.08, 0xff6699, 0.18, 0.06, 0),
        box(0.08, 0.06, 0.08, 0xffcc00, -0.12, 0.06, 0.14),
        box(0.08, 0.06, 0.08, 0xff99cc, 0.0, 0.06, -0.18),
      );

    // ─ bow ─
    case 'bow':
      return group(
        box(0.2, 0.12, 0.06, 0xff66aa, -0.1, 0.06, 0),
        box(0.2, 0.12, 0.06, 0xff66aa, 0.1, 0.06, 0),
        box(0.06, 0.06, 0.06, 0xdd4488, 0, 0.06, 0),
        box(0.04, 0.14, 0.04, 0xff66aa, 0.06, -0.04, 0), // tail
        box(0.04, 0.14, 0.04, 0xff66aa, -0.06, -0.04, 0),
      );

    // ─ mini_top_hat ─
    case 'mini_top_hat':
      return group(
        box(0.25, 0.03, 0.25, 0x111111, 0, 0, 0),
        box(0.15, 0.2, 0.15, 0x111111, 0, 0.115, 0),
        box(0.16, 0.02, 0.16, 0x882222, 0, 0.06, 0), // band
      );

    // ─ bowler ─
    case 'bowler':
      return group(
        box(0.5, 0.04, 0.5, 0x222222, 0, 0, 0),
        box(0.36, 0.2, 0.36, 0x222222, 0, 0.12, 0),
        box(0.32, 0.06, 0.32, 0x222222, 0, 0.24, 0), // rounded top
      );

    // ─ magician_hat ─
    case 'magician_hat':
      return group(
        box(0.55, 0.04, 0.55, 0x111133, 0, 0, 0),
        box(0.3, 0.35, 0.3, 0x111133, 0, 0.195, 0),
        box(0.08, 0.08, 0.08, 0xffff00, 0, 0.25, 0.16), // star
      );

    // ─ flower ─
    case 'flower':
      return group(
        box(0.06, 0.12, 0.06, 0x33aa33, 0, 0.06, 0),
        box(0.16, 0.06, 0.06, 0xff6699, 0, 0.15, 0),
        box(0.06, 0.06, 0.16, 0xff6699, 0, 0.15, 0),
        box(0.06, 0.06, 0.06, 0xffcc00, 0, 0.15, 0), // center
      );

    // ─ robin_hood ─
    case 'robin_hood':
      return group(
        box(0.42, 0.2, 0.42, 0x336633, 0, 0.1, 0),
        box(0.15, 0.06, 0.06, 0x336633, 0.24, 0.16, 0), // brim fold
        box(0.04, 0.15, 0.04, 0xcc3333, 0.12, 0.25, 0), // feather
      );

    // ─ scarf ─
    case 'scarf':
      return group(
        box(0.46, 0.1, 0.46, 0xcc6633, 0, 0.05, 0),
        box(0.1, 0.2, 0.06, 0xcc6633, 0.15, -0.06, 0.2), // hanging end
      );

    // ─ spike_collar ─
    case 'spike_collar':
      return group(
        box(0.46, 0.06, 0.46, 0x333333, 0, 0.03, 0),
        box(0.04, 0.08, 0.04, 0xcccccc, 0.16, 0.1, 0),
        box(0.04, 0.08, 0.04, 0xcccccc, -0.16, 0.1, 0),
        box(0.04, 0.08, 0.04, 0xcccccc, 0, 0.1, 0.16),
        box(0.04, 0.08, 0.04, 0xcccccc, 0, 0.1, -0.16),
      );

    // ─ viking_helmet ─
    case 'viking_helmet':
      return group(
        box(0.48, 0.22, 0.48, 0x888866, 0, 0.11, 0),
        box(0.06, 0.2, 0.1, 0xddddaa, -0.26, 0.22, 0), // left horn
        box(0.06, 0.2, 0.1, 0xddddaa, 0.26, 0.22, 0), // right horn
        box(0.5, 0.03, 0.12, 0x666644, 0, 0.01, 0.2), // nose guard
      );

    // ─ ranger_hat ─
    case 'ranger_hat':
      return group(
        box(0.55, 0.04, 0.55, 0x665533, 0, 0, 0),
        box(0.3, 0.2, 0.3, 0x665533, 0, 0.12, 0),
        box(0.12, 0.04, 0.04, 0x665533, 0, 0.14, 0.28), // front pinch
      );

    // ─ flower_crown ─
    case 'flower_crown':
      return group(
        box(0.44, 0.04, 0.44, 0x33aa33, 0, 0.02, 0),
        box(0.08, 0.08, 0.08, 0xff6699, 0.16, 0.08, 0),
        box(0.08, 0.08, 0.08, 0xffcc00, -0.16, 0.08, 0),
        box(0.08, 0.08, 0.08, 0xff99cc, 0, 0.08, 0.16),
        box(0.08, 0.08, 0.08, 0xaaccff, 0, 0.08, -0.16),
      );

    // ─ fez ─
    case 'fez':
      return group(
        box(0.3, 0.22, 0.3, 0xaa2222, 0, 0.11, 0),
        box(0.32, 0.02, 0.32, 0xaa2222, 0, 0, 0),
        box(0.02, 0.08, 0.02, 0x222222, 0, 0.26, 0), // tassel string
        box(0.04, 0.04, 0.04, 0x222222, 0.03, 0.24, 0), // tassel
      );

    // ─ purple_top_hat ─
    case 'purple_top_hat':
      return group(
        box(0.5, 0.05, 0.5, 0x440066, 0, 0, 0),
        box(0.3, 0.4, 0.3, 0x440066, 0, 0.225, 0),
        box(0.32, 0.02, 0.32, 0x9933cc, 0, 0.1, 0), // band
      );

    // ─ mini_crown ─
    case 'mini_crown':
      return group(
        box(0.22, 0.05, 0.22, 0xffd700, 0, 0.025, 0),
        box(0.04, 0.08, 0.04, 0xffd700, -0.07, 0.085, 0),
        box(0.04, 0.1, 0.04, 0xffd700, 0, 0.1, 0),
        box(0.04, 0.08, 0.04, 0xffd700, 0.07, 0.085, 0),
      );

    // ─ king_crown ─
    case 'king_crown':
      return group(
        box(0.46, 0.08, 0.46, 0xffd700, 0, 0.04, 0),
        box(0.06, 0.16, 0.06, 0xffd700, -0.16, 0.16, 0),
        box(0.06, 0.2, 0.06, 0xffd700, 0, 0.18, 0),
        box(0.06, 0.16, 0.06, 0xffd700, 0.16, 0.16, 0),
        box(0.04, 0.04, 0.04, 0xff0000, 0, 0.08, 0.23), // ruby
      );

    // ─ lilypad ─
    case 'lilypad':
      return group(
        box(0.5, 0.03, 0.5, 0x33aa33, 0, 0.015, 0),
        box(0.06, 0.06, 0.06, 0xff66aa, 0.1, 0.05, 0.1), // small flower
      );

    // ─ straw_hat ─
    case 'straw_hat':
      return group(
        box(0.6, 0.03, 0.6, 0xddcc88, 0, 0, 0),
        box(0.32, 0.16, 0.32, 0xddcc88, 0, 0.095, 0),
        box(0.34, 0.02, 0.34, 0xcc3333, 0, 0.05, 0), // ribbon
      );

    // ─ sunglasses ─
    case 'sunglasses':
      return group(
        box(0.14, 0.08, 0.04, 0x111111, -0.1, 0, 0.02), // left lens
        box(0.14, 0.08, 0.04, 0x111111, 0.1, 0, 0.02), // right lens
        box(0.06, 0.02, 0.04, 0x333333, 0, 0.02, 0.02), // bridge
        box(0.04, 0.02, 0.18, 0x333333, -0.18, 0.02, -0.08), // left arm
        box(0.04, 0.02, 0.18, 0x333333, 0.18, 0.02, -0.08), // right arm
      );

    // ─ aviator_helmet ─
    case 'aviator_helmet':
      return group(
        box(0.46, 0.24, 0.46, 0x886633, 0, 0.12, 0),
        box(0.12, 0.1, 0.06, 0xaaddff, -0.1, 0.06, 0.24), // left goggle
        box(0.12, 0.1, 0.06, 0xaaddff, 0.1, 0.06, 0.24), // right goggle
        box(0.06, 0.02, 0.06, 0x886633, 0, 0.06, 0.24), // goggle bridge
      );

    // ─ wizard_hat ─
    case 'wizard_hat':
      return group(
        box(0.55, 0.04, 0.55, 0x2222aa, 0, 0, 0),
        box(0.32, 0.2, 0.32, 0x2222aa, 0, 0.12, 0),
        box(0.2, 0.18, 0.2, 0x2222aa, 0, 0.3, 0),
        box(0.1, 0.14, 0.1, 0x2222aa, 0.02, 0.44, 0.02),
        box(0.06, 0.06, 0.06, 0xffff00, 0.1, 0.18, 0.16), // star
      );

    // ─ halo ─
    case 'halo':
      return group(
        box(0.4, 0.03, 0.4, 0xffffaa, 0, 0.2, 0),
        box(0.3, 0.03, 0.3, 0x000000, 0, 0.2, 0), // inner cutout (dark)
      );

    // ─ crown ─
    case 'crown':
      return group(
        box(0.44, 0.08, 0.44, 0xffd700, 0, 0.04, 0),
        box(0.06, 0.14, 0.06, 0xffd700, -0.14, 0.15, 0),
        box(0.06, 0.18, 0.06, 0xffd700, 0, 0.17, 0),
        box(0.06, 0.14, 0.06, 0xffd700, 0.14, 0.15, 0),
        box(0.06, 0.14, 0.06, 0xffd700, 0, 0.15, 0.14),
      );

    // ─ ivy_moss ─
    case 'ivy_moss':
      return group(
        box(0.46, 0.06, 0.46, 0x336622, 0, 0.03, 0),
        box(0.1, 0.1, 0.1, 0x44aa33, 0.14, 0.1, 0.1),
        box(0.08, 0.08, 0.08, 0x44aa33, -0.12, 0.08, -0.14),
        box(0.08, 0.12, 0.08, 0x338822, 0.2, -0.02, 0.2),
      );

    // ─ stone_helmet ─
    case 'stone_helmet':
      return group(
        box(0.5, 0.26, 0.5, 0x888888, 0, 0.13, 0),
        box(0.52, 0.04, 0.2, 0x777777, 0, 0.02, 0.18), // visor
      );

    // ─ bubble ─
    case 'bubble': {
      const mat = new THREE.MeshLambertMaterial({
        color: 0xaaddff,
        transparent: true,
        opacity: 0.35,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const g = new THREE.Group();
      g.add(mesh);
      return g;
    }

    // ─ cobra_hood ─
    case 'cobra_hood':
      return group(
        box(0.5, 0.3, 0.06, 0x668833, 0, 0.15, -0.05),
        box(0.3, 0.2, 0.06, 0x668833, 0, 0.05, -0.05),
        box(0.06, 0.06, 0.06, 0xffcc00, -0.08, 0.22, 0.0), // left eye
        box(0.06, 0.06, 0.06, 0xffcc00, 0.08, 0.22, 0.0), // right eye
      );

    // ─ mini_beret ─
    case 'mini_beret':
      return group(
        box(0.25, 0.06, 0.25, 0x882244, 0, 0.03, 0),
        box(0.2, 0.05, 0.2, 0x882244, 0.03, 0.08, 0.02),
        box(0.03, 0.03, 0.03, 0x882244, 0.03, 0.12, 0.02),
      );

    // ─ extra_mushroom ─
    case 'extra_mushroom':
      return group(
        box(0.06, 0.12, 0.06, 0xddddaa, 0, 0.06, 0), // stem
        box(0.22, 0.1, 0.22, 0xcc3322, 0, 0.17, 0), // cap
        box(0.06, 0.06, 0.06, 0xffffff, 0.06, 0.22, 0.06), // spot
        box(0.04, 0.04, 0.04, 0xffffff, -0.06, 0.2, -0.04), // spot
      );

    // ─ sleep_cap ─
    case 'sleep_cap':
      return group(
        box(0.42, 0.14, 0.42, 0x4444aa, 0, 0.07, 0),
        box(0.3, 0.1, 0.3, 0x4444aa, 0.06, 0.18, 0.06),
        box(0.2, 0.08, 0.2, 0x4444aa, 0.12, 0.24, 0.12),
        box(0.08, 0.08, 0.08, 0xffffff, 0.16, 0.3, 0.16), // pompom
      );

    // ─ monocle ─
    case 'monocle':
      return group(
        box(0.12, 0.12, 0.02, 0xdddddd, 0.1, 0, 0.02), // lens frame
        box(0.08, 0.08, 0.02, 0xaaddff, 0.1, 0, 0.03), // lens
        box(0.01, 0.2, 0.01, 0xdddddd, 0.1, -0.12, 0.02), // chain
      );

    // ─ glasses ─
    case 'glasses':
      return group(
        box(0.12, 0.08, 0.03, 0x333333, -0.09, 0, 0.02), // left frame
        box(0.12, 0.08, 0.03, 0x333333, 0.09, 0, 0.02), // right frame
        box(0.06, 0.02, 0.03, 0x333333, 0, 0.02, 0.02), // bridge
        box(0.04, 0.02, 0.16, 0x333333, -0.16, 0.02, -0.06), // left arm
        box(0.04, 0.02, 0.16, 0x333333, 0.16, 0.02, -0.06), // right arm
      );

    // ─ pulled_down_hat ─
    case 'pulled_down_hat':
      return group(
        box(0.5, 0.04, 0.5, 0x555555, 0, 0, 0), // brim
        box(0.4, 0.22, 0.4, 0x555555, 0, 0.13, 0), // dome
        box(0.42, 0.06, 0.2, 0x555555, 0, -0.01, 0.16), // pulled brim
      );

    // ─ scarf_wrap ─
    case 'scarf_wrap':
      return group(
        box(0.46, 0.14, 0.46, 0x6644aa, 0, 0.07, 0),
        box(0.46, 0.06, 0.46, 0x553399, 0, 0.0, 0), // lower wrap
        box(0.1, 0.22, 0.06, 0x6644aa, 0.18, -0.04, 0.22), // hanging end
      );

    default: {
      void (hatType as never);
      return group(box(0.3, 0.3, 0.3, 0xff00ff, 0, 0.15, 0));
    }
  }
}

// ── held-item builder ────────────────────────────────────────────────

export function buildHeldItem(itemType: HeldItemType): THREE.Group {
  switch (itemType) {
    case 'dirt_block':
      return group(
        box(0.18, 0.18, 0.18, 0x8b6914, 0, 0, 0),
        box(0.19, 0.04, 0.19, 0x44aa33, 0, 0.1, 0), // grass top
      );

    case 'flower_wilted':
      return group(
        box(0.03, 0.2, 0.03, 0x556622, 0, 0.1, 0),
        box(0.1, 0.06, 0.06, 0x886644, 0.02, 0.22, 0), // drooping head
      );

    case 'severed_arm':
      return group(
        box(0.08, 0.25, 0.08, 0x558844, 0, 0.125, 0), // zombie green arm
        box(0.1, 0.04, 0.1, 0x558844, 0, 0, 0), // hand
      );

    case 'bow_weapon':
      return group(
        box(0.03, 0.35, 0.03, 0x8b6914, 0, 0.175, 0), // stave
        box(0.01, 0.3, 0.01, 0xdddddd, 0.03, 0.175, 0), // string
      );

    case 'bone':
      return group(
        box(0.04, 0.25, 0.04, 0xeeeecc, 0, 0.125, 0),
        box(0.08, 0.04, 0.06, 0xeeeecc, 0, 0.25, 0), // knob top
        box(0.08, 0.04, 0.06, 0xeeeecc, 0, 0, 0), // knob bottom
      );

    case 'rusty_sword':
      return group(
        box(0.04, 0.28, 0.04, 0x996644, 0, 0.24, 0), // blade
        box(0.12, 0.04, 0.04, 0x664422, 0, 0.08, 0), // guard
        box(0.05, 0.1, 0.05, 0x553311, 0, 0.02, 0), // handle
      );

    case 'tnt':
      return group(
        box(0.2, 0.2, 0.2, 0xcc3333, 0, 0.1, 0),
        box(0.22, 0.04, 0.22, 0xffffff, 0, 0.1, 0), // label
        box(0.03, 0.08, 0.03, 0x333333, 0, 0.24, 0), // fuse
      );

    case 'random_block':
      return group(box(0.2, 0.2, 0.2, 0x66aacc, 0, 0.1, 0));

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

    case 'fish_held':
      return group(
        box(0.06, 0.12, 0.18, 0x6699aa, 0, 0.06, 0), // body
        box(0.02, 0.1, 0.08, 0x6699aa, 0, 0.06, -0.12), // tail
      );

    case 'honey_pot':
      return group(
        box(0.16, 0.16, 0.16, 0xcc8833, 0, 0.08, 0),
        box(0.1, 0.04, 0.1, 0x886622, 0, 0.18, 0), // lid
        box(0.18, 0.02, 0.18, 0xffaa00, 0, 0.06, 0), // honey drip
      );

    case 'berry':
      return group(
        box(0.1, 0.1, 0.1, 0xcc2244, 0, 0.05, 0),
        box(0.04, 0.06, 0.04, 0x33aa33, 0, 0.12, 0), // stem
      );

    case 'stolen_item':
      return group(
        box(0.14, 0.14, 0.14, 0xddcc88, 0, 0.07, 0),
        box(0.16, 0.02, 0.16, 0xaa9966, 0, 0.0, 0),
      );

    case 'fly_in_mouth':
      return group(
        box(0.04, 0.04, 0.04, 0x222222, 0, 0.02, 0),
        box(0.06, 0.01, 0.03, 0x88888866, -0.04, 0.03, 0), // left wing
        box(0.06, 0.01, 0.03, 0x88888866, 0.04, 0.03, 0), // right wing
      );

    default: {
      void (itemType as never);
      return group(box(0.15, 0.15, 0.15, 0xff00ff, 0, 0.075, 0));
    }
  }
}

// ── accessory rolling ────────────────────────────────────────────────

const SPECIES_HAT_POOLS: Partial<Record<MobType, HatType[]>> = {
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
};

const PERSONALITY_HAT_POOLS: Record<Personality, HatType[]> = {
  aggressive: ['metal_helmet', 'viking_helmet', 'spike_collar'],
  lazy: ['sleep_cap'],
  curious: ['monocle', 'glasses'],
  timid: ['pulled_down_hat', 'scarf_wrap'],
  social: ['bow_tie_head', 'flower', 'party_hat'],
};

const SPECIES_ITEM_POOLS: Partial<Record<MobType, HeldItemType[]>> = {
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
