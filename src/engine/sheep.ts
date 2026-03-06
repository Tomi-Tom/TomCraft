import * as THREE from 'three';
import { Mob, type MobStats } from './mob';

// ─── Palette ──────────────────────────────────────────────────────────────────
const C_WOOL  = 0xE8E8E8;  // off-white wool
const C_FACE  = 0x888880;  // grey bare face / legs
const C_DARK  = 0x555550;  // darker grey for hooves / shadow

// ─── Sheep ────────────────────────────────────────────────────────────────────

export class Sheep extends Mob {
  protected kind = 'sheep';

  stats(): MobStats {
    return {
      maxHp:          8,
      walkSpeed:      2.3,
      detectRange:    6,
      forgetRange:   10,
      attackRange:    0,
      attackDamage:   0,
      attackCooldown: 99,
      halfW:          0.45,
      height:         1.35,
      passive:        true,
      fleeRange:       5,
      idleSoundInterval: 11,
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

    // ── Thin legs with hooves ─────────────────────────────────────────────────
    const makeLeg = (px: number, pz: number): THREE.Group => {
      const g = new THREE.Group();
      g.add(box(0.20, 0.44, 0.20, C_FACE, 0, -0.16));   // upper leg
      g.add(box(0.20, 0.12, 0.20, C_DARK, 0, -0.39));   // hoof
      g.position.set(px, 0.50, pz);
      return g;
    };
    const flL = makeLeg(-0.24, -0.28);
    const flR = makeLeg( 0.24, -0.28);
    const blL = makeLeg(-0.24,  0.28);
    const blR = makeLeg( 0.24,  0.28);
    group.add(flL, flR, blL, blR);
    this.legLPivot = flL;
    this.legRPivot = flR;
    this.leg3Pivot = blL;
    this.leg4Pivot = blR;

    // ── Fluffy wool body (deliberately oversize / lumpy) ─────────────────────
    group.add(box(0.90, 0.72, 0.70, C_WOOL, 0, 0.86));
    // Extra wool bumps on back and sides for fluffy look
    group.add(box(0.70, 0.18, 0.55, C_WOOL,  0,  1.24,  0.08));  // back ridge
    group.add(box(0.16, 0.54, 0.62, C_WOOL, -0.50, 0.86));        // left side puff
    group.add(box(0.16, 0.54, 0.62, C_WOOL,  0.50, 0.86));        // right side puff

    // ── Head (bare — no wool) ─────────────────────────────────────────────────
    const head = new THREE.Group();
    head.add(box(0.36, 0.44, 0.44, C_FACE, 0,  0.00));
    // Snout slightly protrudes
    head.add(box(0.24, 0.24, 0.12, C_FACE, 0, -0.12, 0.26));
    // Nostril dots
    head.add(box(0.06, 0.06, 0.04, C_DARK, -0.07, -0.15, 0.32));
    head.add(box(0.06, 0.06, 0.04, C_DARK,  0.07, -0.15, 0.32));
    // Eyes
    head.add(box(0.08, 0.08, 0.04, 0x111111, -0.16, 0.04, 0.23));
    head.add(box(0.08, 0.08, 0.04, 0x111111,  0.16, 0.04, 0.23));
    // Wool tuft on top of head
    head.add(box(0.30, 0.18, 0.24, C_WOOL, 0, 0.28, -0.04));
    head.position.set(0, 1.10, -0.50);
    group.add(head);

    return group;
  }
}
