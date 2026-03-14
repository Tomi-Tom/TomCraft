import * as THREE from 'three';
import { Mob, type MobStats } from './mob';

// ─── Colour palette ───────────────────────────────────────────────────────────
const C_SKIN   = 0x7aad6b;  // pale greenish dead skin
const C_SHIRT  = 0x2c4820;  // dark torn shirt
const C_PANTS  = 0x1e3650;  // dark navy trousers
const C_HAIR   = 0x3a2a14;  // dark brown / black hair

// ─── Zombie ───────────────────────────────────────────────────────────────────

export class Zombie extends Mob {
  protected kind = 'zombie';

  stats(): MobStats {
    return {
      maxHp:          10,
      walkSpeed:      2.6,
      detectRange:    16,
      forgetRange:    28,
      attackRange:    1.3,
      attackDamage:   1.0,
      attackCooldown: 1.0,
      idleSoundInterval: 8,
    };
  }

  protected buildMesh(): THREE.Group {
    const group = new THREE.Group();

    const mat = (color: number) =>
      new THREE.MeshLambertMaterial({ color });

    /**
     * Create a box mesh positioned relative to this group's origin.
     * All coordinates: y=0 is the mob's feet.
     */
    const box = (
      w: number, h: number, d: number,
      color: number,
      x: number, y: number, z = 0,
    ): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
      m.position.set(x, y, z);
      return m;
    };

    // ── Head (center y = 1.55) ────────────────────────────────────────────────
    const head = new THREE.Group();
    head.add(box(0.50, 0.50, 0.50, C_SKIN,  0,  0.00)); // base skin
    head.add(box(0.50, 0.14, 0.52, C_HAIR,  0,  0.18)); // hair cap (top half)
    head.add(box(0.10, 0.18, 0.10, 0x333333, -0.12, 0.04, 0.26)); // left eye shadow
    head.add(box(0.10, 0.18, 0.10, 0x333333,  0.12, 0.04, 0.26)); // right eye
    head.add(box(0.06, 0.06, 0.04, 0xdd1111, -0.12, 0.04, 0.27)); // left iris (red glow)
    head.add(box(0.06, 0.06, 0.04, 0xdd1111,  0.12, 0.04, 0.27)); // right iris
    head.position.set(0, 1.55, 0);
    group.add(head);

    // ── Body (center y = 0.975) ───────────────────────────────────────────────
    group.add(box(0.50, 0.60, 0.25, C_SHIRT,  0, 0.975));
    // Torn shirt detail — slightly lighter strip down center
    group.add(box(0.12, 0.55, 0.26, 0x3a5a28,  0, 0.975));

    // ── Left arm pivot (shoulder at y = 1.275) ────────────────────────────────
    const armL = new THREE.Group();
    armL.add(box(0.22, 0.55, 0.22, C_SKIN, 0, -0.275)); // sleeve/hand as one piece
    armL.position.set(-0.36, 1.275, 0);
    group.add(armL);
    this.armLPivot = armL;

    // ── Right arm pivot ────────────────────────────────────────────────────────
    const armR = new THREE.Group();
    armR.add(box(0.22, 0.55, 0.22, C_SKIN, 0, -0.275));
    armR.position.set(0.36, 1.275, 0);
    group.add(armR);
    this.armRPivot = armR;

    // Zombie: arms raised ~60° forward (classic pose)
    this.armBaseRotX  = -Math.PI * 0.33;
    armL.rotation.x   = this.armBaseRotX;
    armR.rotation.x   = this.armBaseRotX;

    // ── Left leg pivot (hip at y = 0.65) ──────────────────────────────────────
    const legL = new THREE.Group();
    legL.add(box(0.22, 0.65, 0.22, C_PANTS, 0, -0.325));
    legL.position.set(-0.12, 0.65, 0);
    group.add(legL);
    this.legLPivot = legL;

    // ── Right leg pivot ────────────────────────────────────────────────────────
    const legR = new THREE.Group();
    legR.add(box(0.22, 0.65, 0.22, C_PANTS, 0, -0.325));
    legR.position.set(0.12, 0.65, 0);
    group.add(legR);
    this.legRPivot = legR;

    return group;
  }
}
