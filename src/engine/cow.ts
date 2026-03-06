import * as THREE from 'three';
import { Mob, type MobStats } from './mob';

// ─── Palette ──────────────────────────────────────────────────────────────────
const C_BODY    = 0x9E5519;  // brownish-red (main coat)
const C_DARK    = 0x7B3A12;  // darker brown for legs
const C_PATCH   = 0xEEEEEE;  // white patches
const C_NOSE    = 0xFFB4A0;  // pink muzzle
const C_HORN    = 0xE8D060;  // pale yellow horn
const C_NOSTRIL = 0x442211;  // dark nostril

// ─── Cow ──────────────────────────────────────────────────────────────────────

export class Cow extends Mob {
  protected kind = 'cow';

  stats(): MobStats {
    return {
      maxHp:          10,
      walkSpeed:      2.2,
      detectRange:     6,
      forgetRange:    12,
      attackRange:     0,
      attackDamage:    0,
      attackCooldown: 99,
      halfW:          0.5,
      height:         1.55,
      passive:        true,
      fleeRange:       6,
      idleSoundInterval: 12,
    };
  }

  protected buildMesh(): THREE.Group {
    const group = new THREE.Group();

    const mat = (c: number) => new THREE.MeshLambertMaterial({ color: c });
    const box = (
      w: number, h: number, d: number,
      color: number,
      x: number, y: number, z = 0,
    ): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
      m.position.set(x, y, z);
      return m;
    };

    // ── 4 Legs (pivot = hip joint at y=0.65) ─────────────────────────────────
    const makeLeg = (px: number, pz: number): THREE.Group => {
      const g = new THREE.Group();
      g.add(box(0.25, 0.65, 0.25, C_DARK, 0, -0.325));
      g.position.set(px, 0.65, pz);
      return g;
    };
    const flL = makeLeg(-0.28, -0.32);  // front-left
    const flR = makeLeg( 0.28, -0.32);  // front-right
    const blL = makeLeg(-0.28,  0.32);  // back-left
    const blR = makeLeg( 0.28,  0.32);  // back-right
    group.add(flL, flR, blL, blR);
    this.legLPivot = flL;
    this.legRPivot = flR;
    this.leg3Pivot = blL;
    this.leg4Pivot = blR;

    // ── Body ─────────────────────────────────────────────────────────────────
    group.add(box(1.00, 0.70, 0.68, C_BODY,  0, 0.975));
    // White patch on left flank
    group.add(box(0.30, 0.40, 0.70, C_PATCH, -0.36, 1.00));
    // White patch on right rump
    group.add(box(0.28, 0.35, 0.35, C_PATCH,  0.38, 0.90, 0.18));

    // ── Udder (underside, behind centre) ─────────────────────────────────────
    group.add(box(0.38, 0.12, 0.24, C_NOSE, 0, 0.60, 0.22));

    // ── Head group (pivot = neck base at y=1.25, z=-0.5) ─────────────────────
    const head = new THREE.Group();
    // Skull
    head.add(box(0.50, 0.50, 0.42, C_BODY,    0,  0.00));
    // Forehead darker stripe
    head.add(box(0.20, 0.14, 0.44, C_DARK,    0,  0.17));
    // Muzzle / snout
    head.add(box(0.34, 0.24, 0.16, C_NOSE,    0, -0.10, 0.27));
    // Nostrils
    head.add(box(0.07, 0.07, 0.04, C_NOSTRIL, -0.09, -0.14, 0.35));
    head.add(box(0.07, 0.07, 0.04, C_NOSTRIL,  0.09, -0.14, 0.35));
    // Eyes (recessed dark)
    head.add(box(0.09, 0.09, 0.03, 0x111111, -0.20, 0.04, 0.22));
    head.add(box(0.09, 0.09, 0.03, 0x111111,  0.20, 0.04, 0.22));
    head.position.set(0, 1.25, -0.55);
    group.add(head);

    // ── Horns ─────────────────────────────────────────────────────────────────
    group.add(box(0.07, 0.22, 0.07, C_HORN, -0.21, 1.56, -0.55));
    group.add(box(0.07, 0.22, 0.07, C_HORN,  0.21, 1.56, -0.55));

    return group;
  }
}
