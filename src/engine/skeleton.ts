import * as THREE from 'three';
import { Mob, type MobStats } from './mob';

// ─── Palette ──────────────────────────────────────────────────────────────────
const C_BONE  = 0xE8E0C0;  // bone ivory
const C_JOINT = 0xA09870;  // darker joint / shadow
const C_BOW   = 0x8B5E2A;  // wooden bow

// ─── Skeleton ─────────────────────────────────────────────────────────────────

export class Skeleton extends Mob {
  protected kind = 'skeleton';

  stats(): MobStats {
    return {
      maxHp:          20,
      walkSpeed:       2.2,
      detectRange:    20,
      forgetRange:    30,
      attackRange:     0,   // handled by ranged logic
      attackDamage:    1.5,
      attackCooldown:  2.0,
      halfW:           0.3,
      height:          1.8,
      rangedAttack:    true,
      keepRange:       7,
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

    // ── Head ──────────────────────────────────────────────────────────────────
    const head = new THREE.Group();
    head.add(box(0.50, 0.50, 0.50, C_BONE,  0,  0.00));
    // Eye sockets (hollow dark recesses)
    head.add(box(0.13, 0.10, 0.04, C_JOINT, -0.12, 0.07, 0.27));
    head.add(box(0.13, 0.10, 0.04, C_JOINT,  0.12, 0.07, 0.27));
    // Nose cavity
    head.add(box(0.06, 0.08, 0.04, C_JOINT,  0.00,-0.02, 0.27));
    // Teeth row
    head.add(box(0.32, 0.05, 0.04, C_BONE,  0.00,-0.11, 0.27));
    head.add(box(0.04, 0.08, 0.04, 0x222200, -0.10,-0.14, 0.27)); // gap
    head.add(box(0.04, 0.08, 0.04, 0x222200,  0.00,-0.14, 0.27));
    head.add(box(0.04, 0.08, 0.04, 0x222200,  0.10,-0.14, 0.27));
    // Skull taper sides
    head.add(box(0.04, 0.40, 0.44, C_JOINT, -0.26, 0.00));
    head.add(box(0.04, 0.40, 0.44, C_JOINT,  0.26, 0.00));
    head.position.set(0, 1.55, 0);
    group.add(head);

    // ── Thin rib-cage body ────────────────────────────────────────────────────
    group.add(box(0.37, 0.62, 0.22, C_BONE,  0, 0.975));
    // Rib detail strips (horizontal lines)
    for (let i = 0; i < 3; i++) {
      group.add(box(0.37, 0.04, 0.24, C_JOINT, 0, 0.72 + i * 0.18));
    }
    // Spine stripe down the back
    group.add(box(0.06, 0.60, 0.04, C_JOINT, 0, 0.975, -0.12));

    // ── Left arm (bow-arm — raised and bent) ──────────────────────────────────
    const armL = new THREE.Group();
    armL.add(box(0.15, 0.55, 0.15, C_BONE, 0, -0.275));
    // Bow (left arm holds it out front)
    const bow = new THREE.Group();
    bow.add(box(0.05, 0.52, 0.05, C_BOW,  0,  0.00));   // main stave
    bow.add(box(0.05, 0.20, 0.08, C_BOW,  0,  0.24, 0.05)); // top curve hint
    bow.add(box(0.05, 0.20, 0.08, C_BOW,  0, -0.24, 0.05)); // bottom curve
    bow.add(box(0.02, 0.50, 0.02, 0x888888, 0, 0.00, 0.06)); // bowstring
    bow.position.set(0.10, -0.22, 0.12);
    armL.add(bow);
    armL.position.set(-0.28, 1.28, 0);
    armL.rotation.x = -Math.PI * 0.15;  // slight forward reach
    group.add(armL);
    this.armLPivot = armL;

    // ── Right arm ─────────────────────────────────────────────────────────────
    const armR = new THREE.Group();
    armR.add(box(0.15, 0.55, 0.15, C_BONE, 0, -0.275));
    armR.position.set(0.28, 1.28, 0);
    group.add(armR);
    this.armRPivot = armR;

    // ── Legs (thin, bony) ─────────────────────────────────────────────────────
    const legL = new THREE.Group();
    legL.add(box(0.18, 0.65, 0.18, C_BONE,  0, -0.325));
    legL.add(box(0.18, 0.04, 0.18, C_JOINT, 0, -0.009)); // knee cap
    legL.position.set(-0.12, 0.65, 0);
    group.add(legL);
    this.legLPivot = legL;

    const legR = new THREE.Group();
    legR.add(box(0.18, 0.65, 0.18, C_BONE,  0, -0.325));
    legR.add(box(0.18, 0.04, 0.18, C_JOINT, 0, -0.009));
    legR.position.set(0.12, 0.65, 0);
    group.add(legR);
    this.legRPivot = legR;

    return group;
  }
}
