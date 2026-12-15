/**
 * @file netherMeshes.ts
 * @description Box-model mesh builders for the six Nether mobs: blaze, ghast, magma cube, piglin, zombified piglin, wither skeleton
 * @author Tomi-Tom
 *
 * All six used to borrow a builder (ghost, zombie, skeleton, slime), so in-world
 * they were indistinguishable from their Overworld donors. Each one now owns its
 * silhouette, its palette and — because a borrowed builder also froze the
 * borrower's MOB_HEIGHT — its own height.
 *
 * Shared conventions with the other builders in this folder: the group origin is
 * at the mob's FEET (y=0), the mob faces -Z, left is -X, and every geometry and
 * material comes from geo()/mat() so it is shared across mobs. Node names are an
 * API, not decoration: 'head', 'body', 'legL/R', 'armL/R' and 'wingL/R' are the
 * ones the render system animates, plus 'rodRingL/R' which the blaze adds.
 *
 * Known cosmetic limit: hats are hung at `head.y + MOB_HEIGHT * 0.25 / 2`, an
 * approximation that assumes a head roughly a quarter of the mob tall. That holds
 * for five of these six; on the ghast, whose head node sits at the centre of a
 * 3-block cube, a hat lands inside the body. It cannot be fixed from a builder —
 * the ghast would have to be dropped from the hat pools in accessoryPools.ts.
 */

import * as THREE from 'three';
import { darken, mat, geo, fin, addEyes, legs, arms } from './shared';

/* ------------------------------------------------------------------ */
/*  BLAZE                                                             */
/* ------------------------------------------------------------------ */

/**
 * One ring of six blaze rods around the core.
 *
 * Named 'rodRingL'/'rodRingR' and never 'wingL'/'wingR': blaze is in FLYERS, so
 * the wing names would hand these to animateWings, which rolls its nodes ±34°
 * fifteen times a second. On a ring of rods that is a shiver. animateBlazeRods
 * spins them about Y instead, slowly and in opposite directions.
 */
function blazeRodRing(g: THREE.Group, name: string, y: number, angleOffset: number): THREE.Group {
  const ring = new THREE.Group();
  ring.name = name;
  ring.position.set(0, y, 0);
  const rodGeo = geo(0.05, 0.44, 0.05);
  const bright = mat(0xff9a1e);
  const dim = mat(darken(0xff9a1e, 0.75));
  for (let i = 0; i < 6; i++) {
    const a = angleOffset + (i * Math.PI) / 3;
    const rod = new THREE.Mesh(rodGeo, i % 2 === 0 ? bright : dim);
    // Radius kept under 0.3 so the rods stay inside the 0.6-wide collider.
    rod.position.set(Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26);
    // Alternating tilt: a perfectly vertical palisade reads as a fence, not fire.
    rod.rotation.z = i % 2 === 0 ? 0.18 : -0.18;
    ring.add(rod);
  }
  g.add(ring);
  return ring;
}

export function buildBlaze(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0xffcc22;
  const hs = 0.42;

  // Floating core: three stacked cubes, the middle one brightest — that is the
  // furnace. No torso, no arms, no legs; a humanoid silhouette here is a miss.
  const coreCubes = [
    { w: 0.34, y: 0.55, c },
    { w: 0.3, y: 0.95, c: darken(c, 1.1) },
    { w: 0.26, y: 1.3, c },
  ];
  for (const cc of coreCubes) {
    const cube = new THREE.Mesh(geo(cc.w, cc.w, cc.w), mat(cc.c));
    cube.position.y = cc.y;
    // The lowest cube is the animation anchor the render system looks for.
    if (cc.y === 0.55) cube.name = 'body';
    g.add(cube);
  }

  // Smoke-dark head: the yellow eyes only read as eyes against a black face.
  const hy = 1.55;
  const head = new THREE.Mesh(geo(hs, 0.4, 0.4), mat(0x3a2a14));
  head.position.set(0, hy, 0);
  head.name = 'head';
  g.add(head);
  addEyes(g, hs, hy, -0.2, { glowColor: 0xffe066 });

  // Two counter-rotating rod rings, offset by 30° so they never line up. Named
  // rodRing*, not wing*: the blaze is a flyer, and animateWings would drive
  // these through ±34° of roll fifteen times a second — a shiver, not a spin.
  // animateBlazeRods turns them about Y instead.
  const lower = blazeRodRing(g, 'rodRingL', 0.75, 0);
  const upper = blazeRodRing(g, 'rodRingR', 1.2, Math.PI / 6);

  // Embers, parented to the rings so they orbit with them. Loose in the group
  // they were four detached cubes hanging motionless in mid-air.
  const emberGeo = geo(0.06, 0.06, 0.06);
  const emberMat = mat(0xffe8a0);
  const embers: [THREE.Group, number, number, number][] = [
    [lower, 0.3, -0.4, 0.08],
    [lower, -0.24, -0.4, -0.2],
    [upper, 0.1, 0.42, 0.29],
    [upper, -0.28, 0.42, -0.12],
  ];
  for (const [ring, x, y, z] of embers) {
    const e = new THREE.Mesh(emberGeo, emberMat);
    e.position.set(x, y, z);
    ring.add(e);
  }

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  GHAST                                                             */
/* ------------------------------------------------------------------ */

/**
 * The ghast's face, laid flat on the front of the cube.
 *
 * Deliberately parented to the group and not to 'head'. The body is a single
 * opaque 3×3×3 block that does not rotate, so a face hung off the head node
 * swung *into* it the moment animateHead ran: the features sit 1.51 out from
 * the centre, the cube's half-width is 1.50, and the face vanished inside its
 * own body. A ghast turns by turning whole anyway.
 */
function ghastFace(g: THREE.Group, skin: number): void {
  const dark = mat(0x1a1a1a);
  const tear = mat(darken(skin, 0.8));
  // Half the cube's depth plus a hair, to sit proud of the front face.
  const z = -1.51;
  // Features are placed against the cube's centre, which is where the body sits.
  const cy = 2.5;
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(geo(0.34, 0.1, 0.04), dark);
    eye.position.set(0.42 * side, cy + 0.3, z);
    g.add(eye);
    const streak = new THREE.Mesh(geo(0.1, 0.55, 0.03), tear);
    streak.position.set(0.42 * side, cy - 0.03, z + 0.005);
    g.add(streak);
  }
  const mouth = new THREE.Mesh(geo(0.7, 0.34, 0.04), dark);
  mouth.position.set(0, cy - 0.35, z);
  g.add(mouth);
}

/** The nine hanging tentacles, three segments each, tapering and darkening. */
function ghastTentacles(g: THREE.Group, skin: number): void {
  const segments = [
    { w: 0.34, h: 0.34, y: 0.85, f: 0.9 },
    { w: 0.26, h: 0.3, y: 0.53, f: 0.82 },
    { w: 0.18, h: 0.26, y: 0.25, f: 0.74 },
  ];
  const spread = [-0.9, 0, 0.9];
  for (const x of spread) {
    for (const z of spread) {
      for (const s of segments) {
        const seg = new THREE.Mesh(geo(s.w, s.h, s.w), mat(darken(skin, s.f)));
        seg.position.set(x, s.y, z);
        g.add(seg);
      }
      // The middle tentacle runs one segment longer, down to y=0, so the model
      // reaches the ground plane its 4x4 collider starts from.
      if (x === 0 && z === 0) {
        const tip = new THREE.Mesh(geo(0.14, 0.24, 0.14), mat(darken(skin, 0.66)));
        tip.position.set(0, 0.12, 0);
        g.add(tip);
      }
    }
  }
}

export function buildGhast(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  // Warm off-white, deliberately not the bluish 0xf0f0ff of the ghost, and
  // deliberately opaque: the ghast is a pale mass, not a spectre. It also avoids
  // three blocks' worth of transparent faces fighting over draw order.
  const c = 0xf2f0ee;

  // One 3x3x3 cube from y=1 to y=4 — the top of the model IS MOB_HEIGHT, so the
  // health bar finally sits above the mob instead of inside it.
  const body = new THREE.Mesh(geo(3, 3, 3), mat(c));
  body.position.y = 2.5;
  body.name = 'body';
  g.add(body);

  // Skin plates, irregularly placed, to break up three bare block faces.
  const plateMat = mat(darken(c, 0.93));
  const frontGeo = geo(0.5, 0.4, 0.02);
  const sideGeo = geo(0.02, 0.4, 0.5);
  const front = [
    [-1.05, 3.45],
    [1.1, 1.6],
    [-0.85, 1.35],
  ];
  for (const [x, y] of front) {
    const p = new THREE.Mesh(frontGeo, plateMat);
    p.position.set(x, y, -1.51);
    g.add(p);
  }
  const sides = [
    [1, 3.2, 0.6],
    [-1, 1.7, -0.7],
    [1, 2.6, 0.95],
  ];
  for (const [side, y, z] of sides) {
    const p = new THREE.Mesh(sideGeo, plateMat);
    p.position.set(1.51 * side, y, z);
    g.add(p);
  }

  // Empty anchor at the cube's centre: animateHead and the hat both need a node
  // called 'head', but nothing may hang off it here — see ghastFace.
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 2.5, 0);
  g.add(head);
  ghastFace(g, c);

  // Not named 'wingL'/'wingR': ghast is a FLYER, and animateWings would flap a
  // three-block cube's tentacles at 15 Hz. Unnamed, animateWings is a no-op.
  ghastTentacles(g, c);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  MAGMA CUBE                                                        */
/* ------------------------------------------------------------------ */
export function buildMagmaCube(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const crust = 0x2b1a16;
  const crustAlt = 0x33201a;

  // Crusted basalt slabs, narrowing as they stack.
  const slabs = [
    { w: 0.78, h: 0.16, y: 0.08, c: crust },
    { w: 0.7, h: 0.15, y: 0.29, c: crustAlt },
    { w: 0.6, h: 0.14, y: 0.49, c: crust },
    { w: 0.46, h: 0.12, y: 0.68, c: crustAlt },
  ];
  for (const s of slabs) {
    const slab = new THREE.Mesh(geo(s.w, s.h, s.w), mat(s.c));
    slab.position.y = s.y;
    if (s.y === 0.08) slab.name = 'body';
    g.add(slab);
  }

  // Lava seams bulging out between the slabs. Read from a distance, the mob is a
  // black stack striped with orange — the magma cube's whole signature. Opaque
  // throughout: translucency is what says "slime", and this is not one.
  // Heights chosen so each seam reaches both slabs it sits between: at 0.05—0.06
  // the stack had three see-through slits, thin but lit from behind by the sky.
  const seams = [
    { w: 0.8, h: 0.07, y: 0.18, c: 0xff5a00 },
    { w: 0.72, h: 0.08, y: 0.38, c: 0xff5a00 },
    { w: 0.62, h: 0.08, y: 0.58, c: 0xffa42a },
  ];
  for (const s of seams) {
    const seam = new THREE.Mesh(geo(s.w, s.h, s.w), mat(s.c));
    seam.position.y = s.y;
    g.add(seam);
  }

  // Two embers and a glowing slit, not addEyes(): a lava cube has no sclera.
  const eyeMat = mat(0xffd24a);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(geo(0.09, 0.07, 0.04), eyeMat);
    eye.position.set(0.11 * side, 0.7, -0.24);
    g.add(eye);
  }
  const mouth = new THREE.Mesh(geo(0.2, 0.04, 0.04), mat(0xff5a00));
  mouth.position.set(0, 0.638, -0.24);
  g.add(mouth);

  // Cracks glowing through the crust on the flanks.
  const crackGeo = geo(0.05, 0.03, 0.02);
  const cracks = [
    [-0.2, 0.09, -0.4],
    [0.24, 0.1, 0.4],
    [0.16, 0.49, -0.31],
    [-0.18, 0.5, 0.31],
  ];
  for (const [x, y, z] of cracks) {
    const crack = new THREE.Mesh(crackGeo, eyeMat);
    crack.position.set(x, y, z);
    g.add(crack);
  }

  // Empty head node, as buildSlime does, to give animateHead and the hat an
  // anchor. Placed so that head.y + MOB_HEIGHT * 0.125 lands on the top slab.
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0.62, 0);
  g.add(head);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  PIGLINS (shared skeleton, two distinct builders)                  */
/* ------------------------------------------------------------------ */

interface PiglinLook {
  /** Torso and arms. */
  skin: number;
  /** Head cube, a shade lighter than the torso on both variants. */
  head: number;
  /** Snout and ears — stays pink on the zombified one, that is the "it used to be a piglin" tell. */
  face: number;
  /** Trousers. */
  cloth: number;
  /** Hair fringe. */
  hair: number;
  /** False on the zombified one: the left ear has been torn off. */
  bothEars: boolean;
  /** Passed straight to addEyes; the undead variant glows and is asymmetric. */
  eyes: { asymmetric?: boolean; glowColor?: number };
}

/**
 * The proportions both piglins share. Not exported: the two wrappers below must
 * stay distinct function objects, because mobHeights.test.ts groups types by
 * builder identity and requires everything sharing one builder to declare one
 * height. Two wrappers over one body is two builders, and two heights if needed.
 *
 * Target visual height 1.9, reached at 1.88 by the top of the hair fringe.
 */
function buildPiglinBody(look: PiglinLook): THREE.Group {
  const g = new THREE.Group();
  const lh = 0.66;
  const bh = 0.68;
  const hs = 0.5;

  // Bare belly: no shirt at all, which is already a clean break from the zombie.
  const body = new THREE.Mesh(geo(hs, bh, 0.28), mat(look.skin));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  const hy = lh + bh + 0.24;
  const head = new THREE.Mesh(geo(hs, 0.48, 0.46), mat(look.head));
  head.position.set(0, hy, 0);
  head.name = 'head';
  g.add(head);

  const fringe = new THREE.Mesh(geo(0.52, 0.1, 0.48), mat(look.hair));
  fringe.position.y = 1.83;
  g.add(fringe);

  // Distinctive n°1: the snout. Nothing else in the bestiary has one this blunt.
  const snout = new THREE.Mesh(geo(0.26, 0.16, 0.14), mat(darken(look.face, 0.95)));
  snout.position.set(0, 1.48, -0.29);
  g.add(snout);
  const nostrilGeo = geo(0.05, 0.05, 0.02);
  const nostrilMat = mat(0x6a3a3a);
  for (const side of [-1, 1]) {
    const n = new THREE.Mesh(nostrilGeo, nostrilMat);
    n.position.set(0.06 * side, 1.48, -0.365);
    g.add(n);
  }

  // Distinctive n°2: floppy ears, tilted so they hang instead of sticking out.
  const earGeo = geo(0.06, 0.16, 0.13);
  const earMat = mat(look.face);
  for (const side of [-1, 1]) {
    if (side === -1 && !look.bothEars) continue;
    const ear = new THREE.Mesh(earGeo, earMat);
    ear.position.set(0.28 * side, 1.55, 0);
    ear.rotation.z = -0.55 * side;
    g.add(ear);
  }

  addEyes(g, hs, 1.66, -0.23, look.eyes);

  legs(g, look.cloth, lh, lh, 'legL', 'legR', 0.13, 0, 0.16);
  // 0.31 rather than the default 0.36: this torso is 0.5 wide, so the stock
  // offset would leave the shoulders hanging in the air.
  arms(g, look.skin, 0.58, lh + bh, 0.13, 0.31);

  return g;
}

export function buildPiglin(_variant?: number): THREE.Group {
  const g = buildPiglinBody({
    skin: 0xe8a2a2,
    head: 0xf0b0ab,
    face: 0xf0b0ab,
    cloth: 0x6a4a30,
    hair: 0x4a3a2a,
    bothEars: true,
    // Plain dark eyes: this one is alive. The glow is reserved for the undead.
    eyes: {},
  });

  // Distinctive n°3: gold. A piglin without it does not read as a piglin.
  const gold = mat(0xf0c02a);
  const belt = new THREE.Mesh(geo(0.52, 0.07, 0.3), gold);
  belt.position.y = 0.7;
  g.add(belt);
  const pauldron = new THREE.Mesh(geo(0.16, 0.1, 0.26), gold);
  pauldron.position.set(0.3, 1.3, 0);
  g.add(pauldron);

  return fin(g);
}

export function buildZombifiedPiglin(_variant?: number): THREE.Group {
  const g = buildPiglinBody({
    // Sickly olive flesh, but the snout and the surviving ear stay desaturated
    // pink: that contrast is what separates it from a plain zombie at a glance.
    skin: 0x8fae72,
    head: 0x9cbb7e,
    face: 0xc09090,
    cloth: 0x5a6a4a,
    hair: 0x4a3a2a,
    bothEars: false,
    eyes: { asymmetric: true, glowColor: 0x9ade5a },
  });

  // Distinctive n°1: bone showing through the right flank, and a bare forearm.
  const bone = mat(0xdcd0b0);
  const plateGeo = geo(0.1, 0.16, 0.02);
  for (const y of [0.95, 1.12, 1.28]) {
    const plate = new THREE.Mesh(plateGeo, bone);
    plate.position.set(0.22, y, -0.15);
    g.add(plate);
  }
  const armL = g.getObjectByName('armL');
  if (armL) {
    // Slightly fatter than the 0.13 arm so it shows as a sleeve of bare bone.
    const forearm = new THREE.Mesh(geo(0.14, 0.26, 0.14), bone);
    forearm.position.y = -0.45;
    armL.add(forearm);
  }

  const blood = new THREE.Mesh(geo(0.14, 0.1, 0.01), mat(0x6a2a2a));
  blood.position.set(-0.12, 1.06, -0.145);
  g.add(blood);

  // Tarnished gold where the living piglin wears bright gold, and no belt.
  const pauldron = new THREE.Mesh(geo(0.16, 0.1, 0.26), mat(0x7a6a3a));
  pauldron.position.set(0.3, 1.3, 0);
  g.add(pauldron);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  WITHER SKELETON                                                   */
/* ------------------------------------------------------------------ */
export function buildWitherSkeleton(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x2e2e2e;
  const relief = 0x484848;
  const lh = 0.9;
  const bh = 0.9;
  const hs = 0.58;

  // Broader and deeper than the skeleton's 0.35x0.45x0.18 torso: this one is
  // meant to look like it outweighs you, not like a taller Overworld skeleton.
  const by = lh + 0.45;
  const body = new THREE.Mesh(geo(0.42, 0.56, 0.22), mat(c));
  body.position.y = by;
  body.name = 'body';
  g.add(body);

  const pelvis = new THREE.Mesh(geo(0.34, 0.14, 0.2), mat(relief));
  pelvis.position.y = lh + 0.1;
  g.add(pelvis);

  // Distinctive n°1: pale ribs on a black frame. Without them the silhouette is
  // just a tall black humanoid, which is the enderman's.
  const ribGeo = geo(0.38, 0.04, 0.02);
  const ribMat = mat(0x5c5c5c);
  for (const dy of [-0.2, -0.07, 0.06, 0.19]) {
    const rib = new THREE.Mesh(ribGeo, ribMat);
    rib.position.set(0, by + dy, -0.12);
    g.add(rib);
  }
  // Spine, run the full torso height so the neck is not a gap.
  const spine = new THREE.Mesh(geo(0.05, 0.9, 0.05), mat(relief));
  spine.position.set(0, by, 0.12);
  g.add(spine);

  // Distinctive n°2: a skull markedly wider than it is tall.
  const hy = lh + bh + 0.21;
  const head = new THREE.Mesh(geo(hs, 0.42, 0.44), mat(c));
  head.position.set(0, hy, 0);
  head.name = 'head';
  g.add(head);
  const jaw = new THREE.Mesh(geo(0.48, 0.07, 0.34), mat(relief));
  jaw.position.set(0, hy - 0.23, -0.04);
  g.add(jaw);

  // Hollow sockets with an ember inside — no addEyes(), a white sclera would
  // make it look alive.
  const socketGeo = geo(0.11, 0.1, 0.05);
  const socketMat = mat(0x0d0d0d);
  const emberGeo = geo(0.05, 0.05, 0.03);
  const emberMat = mat(0xff5522);
  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(socketGeo, socketMat);
    socket.position.set(0.13 * side, hy + 0.02, -0.22);
    g.add(socket);
    const ember = new THREE.Mesh(emberGeo, emberMat);
    ember.position.set(0.13 * side, hy + 0.02, -0.245);
    g.add(ember);
  }

  // Distinctive n°3: skull horns. These set the top of the model, hence
  // MOB_HEIGHT and where the health bar hangs, so they derive from the skull
  // rather than from a constant that would silently stop following it.
  const hornGeo = geo(0.07, 0.16, 0.07);
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(hornGeo, mat(relief));
    horn.position.set(0.2 * side, hy + 0.29, 0.06);
    horn.rotation.x = 0.4;
    g.add(horn);
  }

  legs(g, c, lh, lh, 'legL', 'legR', 0.12, 0, 0.11);
  arms(g, c, 0.78, 1.62, 0.11, 0.26);

  // Distinctive n°4: the stone sword, parented to 'armR' so it swings with the
  // arm. Safe to build in: heldItem accessories are only drawn from
  // SPECIES_ITEM_POOLS, which has no wither_skeleton entry, so nothing else ever
  // occupies that hand.
  const armR = g.getObjectByName('armR');
  if (armR) {
    const guard = new THREE.Mesh(geo(0.18, 0.05, 0.05), mat(0x5a4a3a));
    guard.position.y = -0.7;
    armR.add(guard);
    const blade = new THREE.Mesh(geo(0.06, 0.62, 0.11), mat(0x8a8a8a));
    blade.name = 'sword';
    blade.position.y = -1.02;
    armR.add(blade);
  }

  return fin(g);
}
