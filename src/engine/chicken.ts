import * as THREE from 'three';
import { Mob, type MobStats } from './mob';

// ─── Palette ──────────────────────────────────────────────────────────────────
const C_BODY  = 0xFFFFFF;  // white feathers
const C_WING  = 0xE0E0E0;  // slightly grey wings
const C_BEAK  = 0xFFA020;  // orange beak
const C_COMB  = 0xFF2020;  // red comb
const C_LEG   = 0xFFA020;  // orange legs

// ─── Chicken ──────────────────────────────────────────────────────────────────

export class Chicken extends Mob {
  protected kind = 'chicken';

  stats(): MobStats {
    return {
      maxHp:          4,
      walkSpeed:      2.5,
      detectRange:    5,
      forgetRange:    8,
      attackRange:    0,
      attackDamage:   0,
      attackCooldown: 99,
      halfW:          0.22,
      height:         0.90,
      passive:        true,
      fleeRange:       4,
      idleSoundInterval: 7,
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

    // ── Thin two-legged stance (pivot y=0.42) ─────────────────────────────────
    const makeLeg = (px: number): THREE.Group => {
      const g = new THREE.Group();
      // Upper leg (thigh)
      g.add(box(0.10, 0.28, 0.10, C_BODY, 0, -0.10));
      // Lower leg / shin
      g.add(box(0.08, 0.20, 0.08, C_LEG,  0, -0.32));
      // Foot (flat)
      g.add(box(0.18, 0.04, 0.14, C_LEG,  0, -0.43, 0.04));
      g.position.set(px, 0.42, 0);
      return g;
    };
    const legL = makeLeg(-0.09);
    const legR = makeLeg( 0.09);
    group.add(legL, legR);
    this.legLPivot = legL;
    this.legRPivot = legR;

    // ── Round plump body ──────────────────────────────────────────────────────
    group.add(box(0.44, 0.40, 0.38, C_BODY,  0, 0.60));
    // Tail feather (small up-turned box)
    group.add(box(0.22, 0.18, 0.08, C_WING,  0, 0.74, 0.22));

    // ── Wings (slightly darker, flat on sides) ────────────────────────────────
    group.add(box(0.06, 0.28, 0.32, C_WING, -0.26, 0.60));
    group.add(box(0.06, 0.28, 0.32, C_WING,  0.26, 0.60));

    // ── Head ──────────────────────────────────────────────────────────────────
    const head = new THREE.Group();
    head.add(box(0.26, 0.26, 0.26, C_BODY, 0,  0.00));
    // Beak (two thin horizontal strips — upper and lower mandible)
    head.add(box(0.10, 0.06, 0.10, C_BEAK, 0,  0.02, 0.16));
    head.add(box(0.08, 0.04, 0.08, C_BEAK, 0, -0.04, 0.16));
    // Comb (jagged red spike on top)
    head.add(box(0.08, 0.14, 0.18, C_COMB,  0.00, 0.18, -0.02));
    head.add(box(0.06, 0.10, 0.08, C_COMB, -0.08, 0.16,  0.04));
    // Wattle (red dewlap under beak)
    head.add(box(0.07, 0.09, 0.06, C_COMB,  0, -0.09, 0.12));
    // Eyes
    head.add(box(0.06, 0.06, 0.04, 0x111111, -0.13, 0.03, 0.14));
    head.add(box(0.06, 0.06, 0.04, 0x111111,  0.13, 0.03, 0.14));
    head.position.set(0, 0.93, -0.22);
    group.add(head);

    return group;
  }
}
