import * as THREE from 'three';
import { Mob, type MobStats } from './mob';

// ─── Palette ──────────────────────────────────────────────────────────────────
const C_GREEN = 0x4BA443;   // bright creeper green
const C_DARK  = 0x2C6425;   // dark green (body depth / shading panels)
const C_BLACK = 0x0A0A0A;   // eyes / mouth

// ─── Creeper ──────────────────────────────────────────────────────────────────

export class Creeper extends Mob {
  protected kind = 'creeper';

  stats(): MobStats {
    return {
      maxHp:            20,
      walkSpeed:         2.8,
      detectRange:       16,
      forgetRange:       24,
      attackRange:       1.6,
      attackDamage:      7,   // big explosion hit
      attackCooldown:  999,   // one-shot then dies
      halfW:             0.3,
      height:            1.75,
      suicideOnAttack:   true,
      idleSoundInterval: 5,   // hiss while approaching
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

    // ── 4 Short stumpy legs (pivot y=0.375) ───────────────────────────────────
    const makeLeg = (px: number, pz: number): THREE.Group => {
      const g = new THREE.Group();
      g.add(box(0.25, 0.375, 0.25, C_GREEN, 0, -0.1875));
      g.add(box(0.25, 0.04,  0.25, C_DARK,  0, -0.355));  // dark base strip
      g.position.set(px, 0.375, pz);
      return g;
    };
    const flL = makeLeg(-0.125, -0.135);
    const flR = makeLeg( 0.125, -0.135);
    const blL = makeLeg(-0.125,  0.135);
    const blR = makeLeg( 0.125,  0.135);
    group.add(flL, flR, blL, blR);
    this.legLPivot = flL;
    this.legRPivot = flR;
    this.leg3Pivot = blL;
    this.leg4Pivot = blR;

    // ── Body ──────────────────────────────────────────────────────────────────
    group.add(box(0.50, 0.75, 0.375, C_GREEN, 0, 0.75));
    // Darker panels on sides for depth (Minecraft pixel-art look)
    group.add(box(0.04, 0.70, 0.30,  C_DARK, -0.26, 0.75));
    group.add(box(0.04, 0.70, 0.30,  C_DARK,  0.26, 0.75));
    // Dark horizontal stripe top of body
    group.add(box(0.50, 0.05, 0.38,  C_DARK,  0, 1.115));

    // ── Head ──────────────────────────────────────────────────────────────────
    const head = new THREE.Group();
    // Main head cube
    head.add(box(0.50, 0.50, 0.50, C_GREEN, 0, 0.00));
    // Darker side panels
    head.add(box(0.04, 0.45, 0.44, C_DARK, -0.26, 0.00));
    head.add(box(0.04, 0.45, 0.44, C_DARK,  0.26, 0.00));
    // ── Face (angry creeper expression on front face z=+0.25) ─────────────────
    // Left eye (tall rectangle)
    head.add(box(0.14, 0.16, 0.04, C_BLACK, -0.12,  0.09, 0.27));
    // Right eye
    head.add(box(0.14, 0.16, 0.04, C_BLACK,  0.12,  0.09, 0.27));
    // Nose bridge (small square between eyes, lower)
    head.add(box(0.10, 0.10, 0.04, C_BLACK,  0.00, -0.02, 0.27));
    // Mouth — jagged row (4 small squares alternating)
    head.add(box(0.10, 0.10, 0.04, C_BLACK, -0.16, -0.12, 0.27));
    head.add(box(0.10, 0.14, 0.04, C_BLACK, -0.06, -0.10, 0.27));
    head.add(box(0.10, 0.14, 0.04, C_BLACK,  0.06, -0.10, 0.27));
    head.add(box(0.10, 0.10, 0.04, C_BLACK,  0.16, -0.12, 0.27));

    head.position.set(0, 1.375, 0);
    group.add(head);

    return group;
  }
}
