import * as THREE from 'three';
import { Mob, type MobStats } from './mob';

// ─── Palette ──────────────────────────────────────────────────────────────────
const C_BODY    = 0xF0A0A0;  // pink
const C_SNOUT   = 0xE07070;  // darker pink snout
const C_EAR     = 0xFF8888;  // ear
const C_NOSTRIL = 0x8B3030;  // dark nostril

// ─── Pig ──────────────────────────────────────────────────────────────────────

export class Pig extends Mob {
  protected kind = 'pig';

  stats(): MobStats {
    return {
      maxHp:          10,
      walkSpeed:      2.0,
      detectRange:     6,
      forgetRange:    10,
      attackRange:     0,
      attackDamage:    0,
      attackCooldown: 99,
      halfW:          0.4,
      height:         1.05,
      passive:        true,
      fleeRange:       5,
      idleSoundInterval: 10,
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

    // ── 4 Short legs (pivot y=0.40) ───────────────────────────────────────────
    const makeLeg = (px: number, pz: number): THREE.Group => {
      const g = new THREE.Group();
      g.add(box(0.24, 0.40, 0.24, C_BODY, 0, -0.20));
      g.position.set(px, 0.40, pz);
      return g;
    };
    const flL = makeLeg(-0.22, -0.22);
    const flR = makeLeg( 0.22, -0.22);
    const blL = makeLeg(-0.22,  0.22);
    const blR = makeLeg( 0.22,  0.22);
    group.add(flL, flR, blL, blR);
    this.legLPivot = flL;
    this.legRPivot = flR;
    this.leg3Pivot = blL;
    this.leg4Pivot = blR;

    // ── Chubby body ───────────────────────────────────────────────────────────
    group.add(box(0.75, 0.62, 0.62, C_BODY, 0, 0.71));

    // ── Head ──────────────────────────────────────────────────────────────────
    const head = new THREE.Group();
    // Main skull (big round-ish square)
    head.add(box(0.52, 0.52, 0.44, C_BODY,  0,  0.00));
    // Snout (wide block)
    head.add(box(0.36, 0.28, 0.16, C_SNOUT, 0, -0.06, 0.26));
    // Nostrils on snout face
    head.add(box(0.08, 0.08, 0.04, C_NOSTRIL, -0.10, -0.07, 0.35));
    head.add(box(0.08, 0.08, 0.04, C_NOSTRIL,  0.10, -0.07, 0.35));
    // Eyes
    head.add(box(0.09, 0.09, 0.04, 0x111111, -0.19, 0.09, 0.23));
    head.add(box(0.09, 0.09, 0.04, 0x111111,  0.19, 0.09, 0.23));
    // Ears (flat triangular-ish boxes on top)
    head.add(box(0.13, 0.14, 0.06, C_EAR, -0.21, 0.30, -0.10));
    head.add(box(0.13, 0.14, 0.06, C_EAR,  0.21, 0.30, -0.10));
    head.position.set(0, 0.85, -0.50);
    group.add(head);

    return group;
  }
}
