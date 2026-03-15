import * as THREE from 'three';
import { darken, mat, geo, fin, addEyes, legs } from './shared';

/* ------------------------------------------------------------------ */
/*  COW                                                               */
/* ------------------------------------------------------------------ */
export function buildCow(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x8b5e3c;
  const h = 1.2;
  const lh = h * 0.3;
  const bh = h * 0.35;
  const hs = h * 0.25;
  const bd = 0.7;

  // Body
  const body = new THREE.Mesh(geo(0.5, bh, bd), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // White patches
  const patchMat = mat(0xf5f0e0);
  const p1 = new THREE.Mesh(geo(0.25, 0.15, 0.01), patchMat);
  p1.position.set(0.1, lh + bh * 0.5, -bd / 2 - 0.005);
  g.add(p1);
  const p2 = new THREE.Mesh(geo(0.2, 0.12, 0.01), patchMat);
  p2.position.set(-0.08, lh + bh * 0.7, bd / 2 + 0.005);
  g.add(p2);
  const p3 = new THREE.Mesh(geo(0.01, 0.18, 0.2), patchMat);
  p3.position.set(0.255, lh + bh * 0.4, 0.1);
  g.add(p3);

  // Head
  const hy = lh + bh + hs / 2;
  const hz = -(bd / 2 + hs * 0.3);
  const head = new THREE.Mesh(geo(hs, hs, hs), mat(c));
  head.position.set(0, hy, hz);
  head.name = 'head';
  g.add(head);

  // Pink snout with nostrils
  const snout = new THREE.Mesh(geo(hs * 0.6, hs * 0.35, 0.06), mat(0xffb6c1));
  snout.position.set(0, hy - hs * 0.15, hz - hs / 2 - 0.02);
  g.add(snout);
  for (const x of [-0.03, 0.03]) {
    const nostril = new THREE.Mesh(geo(0.03, 0.02, 0.02), mat(0x222222));
    nostril.position.set(x, hy - hs * 0.15, hz - hs / 2 - 0.04);
    g.add(nostril);
  }

  // Horns
  const hornMat = mat(0xe8dcc8);
  for (const x of [-hs * 0.35, hs * 0.35]) {
    const horn = new THREE.Mesh(geo(0.04, 0.1, 0.04), hornMat);
    horn.position.set(x, hy + hs / 2 + 0.04, hz);
    horn.rotation.z = x < 0 ? 0.3 : -0.3;
    g.add(horn);
  }

  // Udder
  const udder = new THREE.Mesh(geo(0.15, 0.08, 0.12), mat(0xf0b0b0));
  udder.position.set(0, lh - 0.02, 0.1);
  g.add(udder);

  // Bell on neck
  const bell = new THREE.Mesh(geo(0.06, 0.06, 0.06), mat(0xffd700));
  bell.position.set(0, lh + bh * 0.1, hz + hs * 0.3);
  g.add(bell);

  // Tail with dark tuft
  const tail = new THREE.Mesh(geo(0.03, 0.15, 0.03), mat(c));
  tail.position.set(0, lh + bh * 0.7, bd / 2 + 0.02);
  tail.rotation.x = 0.4;
  g.add(tail);
  const tuft = new THREE.Mesh(geo(0.05, 0.05, 0.05), mat(darken(c, 0.5)));
  tuft.position.set(0, lh + bh * 0.55, bd / 2 + 0.08);
  g.add(tuft);

  // Big cute eyes with shine
  addEyes(g, hs, hy, hz - hs / 2, { big: true });

  // Legs
  legs(g, c, lh, lh, 'legFL', 'legFR', 0.18, -bd * 0.35);
  legs(g, c, lh, lh, 'legBL', 'legBR', 0.18, bd * 0.35);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  PIG                                                               */
/* ------------------------------------------------------------------ */
export function buildPig(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0xf0a0a0;
  const h = 0.8;
  const lh = h * 0.25;
  const bh = h * 0.35;
  const hs = h * 0.3;
  const bd = 0.5;

  // Rounder body
  const body = new THREE.Mesh(geo(0.5, 0.3, bd), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // Head
  const hy = lh + bh + hs / 2;
  const hz = -(bd / 2 + hs * 0.2);
  const head = new THREE.Mesh(geo(hs, hs, hs), mat(c));
  head.position.set(0, hy, hz);
  head.name = 'head';
  g.add(head);

  // Large pink snout
  const snout = new THREE.Mesh(geo(hs * 0.55, hs * 0.4, 0.06), mat(0xff9090));
  snout.position.set(0, hy - hs * 0.1, hz - hs / 2 - 0.02);
  g.add(snout);
  for (const x of [-0.025, 0.025]) {
    const nostril = new THREE.Mesh(geo(0.025, 0.02, 0.02), mat(0x884444));
    nostril.position.set(x, hy - hs * 0.1, hz - hs / 2 - 0.04);
    g.add(nostril);
  }

  // Small floppy ears
  for (const x of [-hs * 0.35, hs * 0.35]) {
    const ear = new THREE.Mesh(geo(0.06, 0.06, 0.03), mat(darken(c, 0.85)));
    ear.position.set(x, hy + hs * 0.35, hz + 0.02);
    ear.rotation.z = x < 0 ? 0.5 : -0.5;
    ear.rotation.x = 0.4;
    g.add(ear);
  }

  // Curly tail
  const tail = new THREE.Mesh(geo(0.04, 0.04, 0.04), mat(darken(c, 0.85)));
  tail.position.set(0, lh + bh * 0.7, bd / 2 + 0.03);
  tail.rotation.z = 0.7;
  g.add(tail);

  // Big cute eyes
  addEyes(g, hs, hy, hz - hs / 2, { big: true });

  // Legs
  legs(g, c, lh, lh, 'legFL', 'legFR', 0.15, -bd * 0.35);
  legs(g, c, lh, lh, 'legBL', 'legBR', 0.15, bd * 0.35);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  SHEEP                                                             */
/* ------------------------------------------------------------------ */
export function buildSheep(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0xfff5ee;
  const h = 1.0;
  const lh = h * 0.3;
  const bh = h * 0.35;
  const hs = h * 0.25;
  const bd = 0.6;

  // Main body
  const body = new THREE.Mesh(geo(0.5, bh, bd), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // Volumetric wool (6 overlapping cubes)
  const woolOffsets = [
    { x: 0.15, y: 0.04, z: 0.1 },
    { x: -0.12, y: 0.06, z: -0.08 },
    { x: 0.08, y: -0.02, z: -0.15 },
    { x: -0.1, y: 0.05, z: 0.12 },
    { x: 0.0, y: 0.07, z: 0.0 },
    { x: -0.05, y: -0.03, z: 0.05 },
  ];
  for (const wo of woolOffsets) {
    const f = 0.93 + Math.abs(wo.x + wo.z) * 0.3;
    const wool = new THREE.Mesh(geo(0.18, 0.14, 0.18), mat(darken(c, Math.min(f, 1.0))));
    wool.position.set(wo.x, lh + bh / 2 + wo.y, wo.z);
    g.add(wool);
  }

  // Darker face
  const hy = lh + bh + hs / 2;
  const hz = -(bd / 2 + hs * 0.3);
  const head = new THREE.Mesh(geo(hs, hs, hs), mat(0x8b7d6b));
  head.position.set(0, hy, hz);
  head.name = 'head';
  g.add(head);

  // Small ears poking out
  for (const x of [-hs * 0.45, hs * 0.45]) {
    const ear = new THREE.Mesh(geo(0.06, 0.04, 0.04), mat(0x8b7d6b));
    ear.position.set(x, hy + hs * 0.2, hz);
    g.add(ear);
  }

  // Eyes
  addEyes(g, hs, hy, hz - hs / 2, { big: true });

  // Legs with darker hoof tips
  legs(g, c, lh, lh, 'legFL', 'legFR', 0.18, -bd * 0.35);
  legs(g, c, lh, lh, 'legBL', 'legBR', 0.18, bd * 0.35);
  // Add hoof tips
  const hoofMat = mat(0x444444);
  for (const name of ['legFL', 'legFR', 'legBL', 'legBR']) {
    const leg = g.getObjectByName(name);
    if (leg) {
      const hoof = new THREE.Mesh(geo(0.16, 0.04, 0.16), hoofMat);
      hoof.position.y = -lh + 0.02;
      leg.add(hoof);
    }
  }

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  CHICKEN                                                           */
/* ------------------------------------------------------------------ */
export function buildChicken(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0xf5f5f5;
  const h = 0.6;
  const lh = h * 0.3;
  const bh = h * 0.35;
  const hs = h * 0.25;
  const hy = lh + bh + hs / 2;

  // Body
  const body = new THREE.Mesh(geo(0.3, bh, 0.3), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // Head
  const head = new THREE.Mesh(geo(hs, hs, hs), mat(c));
  head.position.set(0, hy, -0.08);
  head.name = 'head';
  g.add(head);

  // Red comb on head
  const comb = new THREE.Mesh(geo(0.04, 0.06, 0.06), mat(0xcc0000));
  comb.position.set(0, hy + hs / 2 + 0.02, -0.08);
  g.add(comb);

  // Red wattle below beak
  const wattle = new THREE.Mesh(geo(0.03, 0.04, 0.03), mat(0xcc0000));
  wattle.position.set(0, hy - hs * 0.4, -0.08 - hs * 0.55);
  g.add(wattle);

  // Orange beak
  const beak = new THREE.Mesh(geo(0.06, 0.04, 0.06), mat(0xf5a623));
  beak.position.set(0, hy - hs * 0.15, -0.08 - hs * 0.65);
  g.add(beak);

  // Small wings (angled boxes on body sides)
  for (const [x, rz] of [
    [-0.18, 0.3],
    [0.18, -0.3],
  ] as const) {
    const wing = new THREE.Mesh(geo(0.04, bh * 0.6, 0.15), mat(darken(c, 0.9)));
    wing.position.set(x, lh + bh * 0.55, 0.02);
    wing.rotation.z = rz;
    g.add(wing);
  }

  // Tail feathers
  const tail = new THREE.Mesh(geo(0.08, 0.1, 0.06), mat(darken(c, 0.85)));
  tail.position.set(0, lh + bh * 0.8, 0.18);
  tail.rotation.x = -0.4;
  g.add(tail);

  // Eyes
  addEyes(g, hs, hy, -0.08 - hs / 2, { big: true });

  // Orange legs (biped)
  legs(g, 0xf5a623, lh, lh, 'legL', 'legR', 0.08, 0);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  RABBIT                                                            */
/* ------------------------------------------------------------------ */
export function buildRabbit(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0xc9a96e;
  const h = 0.35;
  const lh = h * 0.25;
  const bh = h * 0.35;
  const hs = h * 0.3;
  const hy = lh + bh + hs / 2;

  // Body
  const body = new THREE.Mesh(geo(0.2, bh, 0.2), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // Head
  const head = new THREE.Mesh(geo(hs, hs, hs), mat(c));
  head.position.set(0, hy, 0);
  head.name = 'head';
  g.add(head);

  // Tall ears
  const earMat = mat(c);
  for (const x of [-0.04, 0.04]) {
    const ear = new THREE.Mesh(geo(0.03, 0.12, 0.03), earMat);
    ear.position.set(x, hy + hs / 2 + 0.05, 0);
    g.add(ear);
  }

  // Fluffy tail pompom
  const tail = new THREE.Mesh(geo(0.05, 0.05, 0.05), mat(0xf5f0e0));
  tail.position.set(0, lh + bh * 0.5, 0.12);
  g.add(tail);

  // Whiskers (thin boxes from face sides)
  const whiskerMat = mat(0x888888);
  for (const x of [-1, 1]) {
    for (const yOff of [-0.005, 0.005]) {
      const whisker = new THREE.Mesh(geo(0.06, 0.005, 0.005), whiskerMat);
      whisker.position.set(x * 0.06, hy - hs * 0.1 + yOff, -hs / 2);
      g.add(whisker);
    }
  }

  // Big cute eyes
  addEyes(g, hs, hy, -hs / 2, { big: true });

  // Legs (biped)
  legs(g, c, lh, lh, 'legL', 'legR', 0.06, 0);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  FOX                                                               */
/* ------------------------------------------------------------------ */
export function buildFox(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0xd4712a;
  const h = 0.6;
  const lh = h * 0.25;
  const bh = h * 0.3;
  const hs = h * 0.25;
  const bd = 0.5;

  // Slender body
  const body = new THREE.Mesh(geo(0.3, bh, bd), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // White belly
  const belly = new THREE.Mesh(geo(0.25, bh * 0.5, bd * 0.8), mat(0xfff5ee));
  belly.position.set(0, lh + bh * 0.3, 0);
  g.add(belly);

  // Head
  const hy = lh + bh + hs / 2;
  const hz = -(bd / 2 + hs * 0.2);
  const head = new THREE.Mesh(geo(hs, hs, hs * 1.2), mat(c));
  head.position.set(0, hy, hz);
  head.name = 'head';
  g.add(head);

  // White snout
  const snout = new THREE.Mesh(geo(hs * 0.4, hs * 0.3, hs * 0.4), mat(0xfff5ee));
  snout.position.set(0, hy - hs * 0.15, hz - hs * 0.6);
  g.add(snout);

  // Small nose
  const nose = new THREE.Mesh(geo(0.025, 0.02, 0.02), mat(0x111111));
  nose.position.set(0, hy - hs * 0.05, hz - hs * 0.82);
  g.add(nose);

  // Large pointed ears with white inner
  for (const x of [-hs * 0.3, hs * 0.3]) {
    const ear = new THREE.Mesh(geo(0.05, 0.08, 0.04), mat(c));
    ear.position.set(x, hy + hs / 2 + 0.03, hz + 0.02);
    g.add(ear);
    const earInner = new THREE.Mesh(geo(0.03, 0.05, 0.02), mat(0xfff5ee));
    earInner.position.set(x, hy + hs / 2 + 0.03, hz - 0.01);
    g.add(earInner);
  }

  // Bushy tail: 3 overlapping boxes getting larger, white tip
  const tailBase = new THREE.Mesh(geo(0.08, 0.08, 0.1), mat(c));
  tailBase.position.set(0, lh + bh * 0.6, bd / 2 + 0.05);
  tailBase.rotation.x = 0.3;
  g.add(tailBase);
  const tailMid = new THREE.Mesh(geo(0.1, 0.1, 0.12), mat(c));
  tailMid.position.set(0, lh + bh * 0.5, bd / 2 + 0.14);
  tailMid.rotation.x = 0.5;
  g.add(tailMid);
  const tailTip = new THREE.Mesh(geo(0.12, 0.12, 0.1), mat(0xfff5ee));
  tailTip.position.set(0, lh + bh * 0.35, bd / 2 + 0.22);
  tailTip.rotation.x = 0.6;
  g.add(tailTip);

  // Eyes
  addEyes(g, hs, hy, hz - hs / 2, { big: true });

  // Legs
  legs(g, c, lh, lh, 'legFL', 'legFR', 0.12, -bd * 0.35);
  legs(g, c, lh, lh, 'legBL', 'legBR', 0.12, bd * 0.35);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  BAT                                                               */
/* ------------------------------------------------------------------ */
export function buildBat(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x3d2d4d;

  // Small body
  const body = new THREE.Mesh(geo(0.15, 0.12, 0.12), mat(c));
  body.position.y = 0.15;
  body.name = 'body';
  g.add(body);

  // Head
  const head = new THREE.Mesh(geo(0.12, 0.1, 0.1), mat(c));
  head.position.set(0, 0.26, -0.02);
  head.name = 'head';
  g.add(head);

  // Pointed ears
  for (const x of [-0.04, 0.04]) {
    const ear = new THREE.Mesh(geo(0.03, 0.06, 0.03), mat(c));
    ear.position.set(x, 0.34, -0.02);
    g.add(ear);
  }

  // Small red eyes
  for (const x of [-0.025, 0.025]) {
    const eye = new THREE.Mesh(geo(0.02, 0.015, 0.01), mat(0xcc0000));
    eye.position.set(x, 0.27, -0.08);
    g.add(eye);
  }

  // Large membrane wings
  const wingMat = mat(0x5a4a6a, true, 0.4);
  const wingL = new THREE.Group();
  wingL.name = 'wingL';
  wingL.position.set(-0.2, 0.18, 0);
  const wingLMesh = new THREE.Mesh(geo(0.25, 0.15, 0.02), wingMat);
  wingL.add(wingLMesh);
  g.add(wingL);

  const wingR = new THREE.Group();
  wingR.name = 'wingR';
  wingR.position.set(0.2, 0.18, 0);
  const wingRMesh = new THREE.Mesh(geo(0.25, 0.15, 0.02), wingMat);
  wingR.add(wingRMesh);
  g.add(wingR);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  FROG                                                              */
/* ------------------------------------------------------------------ */
export function buildFrog(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x44bb44;
  const h = 0.35;
  const lh = h * 0.2;
  const bh = 0.2;
  const hs = h * 0.35;

  // Round body
  const body = new THREE.Mesh(geo(0.25, bh, 0.25), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // Yellow belly
  const belly = new THREE.Mesh(geo(0.2, bh * 0.5, 0.2), mat(0xffdd44));
  belly.position.set(0, lh + bh * 0.25, 0);
  g.add(belly);

  // Head
  const hy = lh + bh + hs / 2;
  const head = new THREE.Mesh(geo(hs * 1.2, hs, hs), mat(c));
  head.position.set(0, hy, -0.04);
  head.name = 'head';
  g.add(head);

  // Big bulging eyes (placed higher)
  addEyes(g, hs, hy + hs * 0.25, -0.04 - hs / 2, { big: true });

  // Wide smile
  const smile = new THREE.Mesh(geo(hs * 0.8, 0.015, 0.01), mat(0x225522));
  smile.position.set(0, hy - hs * 0.3, -0.04 - hs / 2 - 0.01);
  g.add(smile);

  // Webbed feet (flat wide boxes as legs)
  legs(g, c, lh, lh, 'legFL', 'legFR', 0.12, -0.08, 0.1);
  legs(g, c, lh, lh, 'legBL', 'legBR', 0.12, 0.08, 0.1);
  // Add webbed foot pads
  for (const name of ['legFL', 'legFR', 'legBL', 'legBR']) {
    const leg = g.getObjectByName(name);
    if (leg) {
      const foot = new THREE.Mesh(geo(0.12, 0.02, 0.1), mat(darken(c, 0.8)));
      foot.position.y = -lh;
      leg.add(foot);
    }
  }

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  TURTLE                                                            */
/* ------------------------------------------------------------------ */
export function buildTurtle(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x4a7a3a;
  const lh = 0.12;

  // Shell dome (2-3 stacked boxes)
  const shell1 = new THREE.Mesh(geo(0.7, 0.15, 0.6), mat(c));
  shell1.position.y = lh + 0.08;
  shell1.name = 'body';
  g.add(shell1);
  const shell2 = new THREE.Mesh(geo(0.55, 0.1, 0.45), mat(darken(c, 0.9)));
  shell2.position.y = lh + 0.2;
  g.add(shell2);
  const shell3 = new THREE.Mesh(geo(0.35, 0.06, 0.3), mat(darken(c, 0.85)));
  shell3.position.y = lh + 0.27;
  g.add(shell3);

  // Brown pattern patches on shell
  const patMat = mat(0x6b4226);
  const shellPatches = [
    { x: 0.1, z: 0.08 },
    { x: -0.12, z: -0.06 },
    { x: 0.05, z: -0.1 },
  ];
  for (const sp of shellPatches) {
    const patch = new THREE.Mesh(geo(0.12, 0.01, 0.1), patMat);
    patch.position.set(sp.x, lh + 0.16, sp.z);
    g.add(patch);
  }

  // Head (retractable, named 'head')
  const head = new THREE.Mesh(geo(0.15, 0.12, 0.15), mat(darken(c, 1.1)));
  head.position.set(0, lh + 0.1, -0.4);
  head.name = 'head';
  g.add(head);

  // Eyes
  addEyes(g, 0.15, lh + 0.12, -0.48, { big: true });

  // Very stubby short legs
  legs(g, c, lh, lh, 'legFL', 'legFR', 0.28, -0.2, 0.1);
  legs(g, c, lh, lh, 'legBL', 'legBR', 0.28, 0.2, 0.1);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  FISH                                                              */
/* ------------------------------------------------------------------ */
export function buildFish(variant?: number): THREE.Group {
  const g = new THREE.Group();
  const palette = [0xff6b6b, 0x4ecdc4, 0xffe66d, 0xa06cd5, 0xff9f43, 0x6bcaff];
  const c = palette[(variant ?? 0) % palette.length];

  // Small body
  const body = new THREE.Mesh(geo(0.2, 0.12, 0.08), mat(c));
  body.position.y = 0.1;
  body.name = 'body';
  g.add(body);

  // Belly (lighter)
  const bellyColor = darken(c, 1.3);
  const belly = new THREE.Mesh(geo(0.16, 0.04, 0.07), mat(bellyColor));
  belly.position.set(0, 0.06, 0);
  g.add(belly);

  // Tail fin
  const tail = new THREE.Mesh(geo(0.02, 0.08, 0.06), mat(darken(c, 0.8)));
  tail.position.set(0, 0.1, 0.12);
  g.add(tail);

  // Side fins
  for (const side of [-1, 1]) {
    const sideFin = new THREE.Mesh(geo(0.06, 0.04, 0.03), mat(darken(c, 0.85)));
    sideFin.position.set(side * 0.1, 0.08, -0.01);
    sideFin.rotation.z = side * -0.4;
    g.add(sideFin);
  }

  // Eyes (one on each side)
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(geo(0.02, 0.02, 0.02), mat(0xffffff));
    eye.position.set(side * 0.08, 0.12, -0.02);
    g.add(eye);
    const pupil = new THREE.Mesh(geo(0.01, 0.01, 0.01), mat(0x111111));
    pupil.position.set(side * 0.09, 0.12, -0.03);
    g.add(pupil);
  }

  // Head group (for consistency)
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0.1, -0.05);
  g.add(head);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  BIRD                                                              */
/* ------------------------------------------------------------------ */
export function buildBird(variant?: number): THREE.Group {
  const g = new THREE.Group();
  const palette = [0xff6b6b, 0x4ecdc4, 0xffe66d, 0xa06cd5, 0xff9f43, 0x6bcaff];
  const c = palette[(variant ?? 0) % palette.length];

  // Small round body
  const body = new THREE.Mesh(geo(0.15, 0.15, 0.15), mat(c));
  body.position.y = 0.18;
  body.name = 'body';
  g.add(body);

  // Head
  const head = new THREE.Mesh(geo(0.1, 0.1, 0.1), mat(c));
  head.position.set(0, 0.3, -0.04);
  head.name = 'head';
  g.add(head);

  // Wings
  const wingMat = mat(darken(c, 0.85));
  const wingLG = new THREE.Group();
  wingLG.name = 'wingL';
  wingLG.position.set(-0.1, 0.2, 0);
  wingLG.add(new THREE.Mesh(geo(0.12, 0.08, 0.02), wingMat));
  g.add(wingLG);

  const wingRG = new THREE.Group();
  wingRG.name = 'wingR';
  wingRG.position.set(0.1, 0.2, 0);
  wingRG.add(new THREE.Mesh(geo(0.12, 0.08, 0.02), wingMat));
  g.add(wingRG);

  // Dark beak
  const beak = new THREE.Mesh(geo(0.03, 0.02, 0.05), mat(0x444444));
  beak.position.set(0, 0.29, -0.11);
  g.add(beak);

  // Tail feathers
  const tail = new THREE.Mesh(geo(0.06, 0.04, 0.06), mat(darken(c, 0.8)));
  tail.position.set(0, 0.2, 0.1);
  tail.rotation.x = -0.3;
  g.add(tail);

  // Small dark eyes
  for (const x of [-0.03, 0.03]) {
    const eye = new THREE.Mesh(geo(0.015, 0.015, 0.01), mat(0x111111));
    eye.position.set(x, 0.31, -0.1);
    g.add(eye);
  }

  // Tiny legs
  legs(g, 0x444444, 0.06, 0.1, 'legL', 'legR', 0.04, 0, 0.02);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  MUSHROOM                                                          */
/* ------------------------------------------------------------------ */
export function buildMushroom(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const capColor = 0xcc3333;
  const bodyColor = 0xf5f0e0;
  const h = 0.4;
  const lh = h * 0.15;

  // Red cap
  const cap = new THREE.Mesh(geo(0.3, 0.12, 0.3), mat(capColor));
  cap.position.y = h - 0.06;
  cap.name = 'body';
  g.add(cap);

  // White spots on cap
  const spotMat = mat(0xf5f0e0);
  const spots = [
    { x: 0.06, z: -0.1 },
    { x: -0.08, z: 0.05 },
    { x: 0.04, z: 0.08 },
    { x: -0.03, z: -0.06 },
  ];
  for (const sp of spots) {
    const spot = new THREE.Mesh(geo(0.05, 0.01, 0.05), spotMat);
    spot.position.set(sp.x, h + 0.005, sp.z);
    g.add(spot);
  }

  // Cream body/stem
  const stem = new THREE.Mesh(geo(0.15, 0.2, 0.15), mat(bodyColor));
  stem.position.y = lh + 0.1;
  g.add(stem);

  // Head (for animation, represents the cap area)
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, h - 0.06, 0);
  g.add(head);

  // Small dark eyes peeking under cap
  for (const x of [-0.05, 0.05]) {
    const eye = new THREE.Mesh(geo(0.025, 0.02, 0.02), mat(0x222222));
    eye.position.set(x, h - 0.14, -0.08);
    g.add(eye);
  }

  // Very stubby legs
  legs(g, bodyColor, lh, lh, 'legL', 'legR', 0.05, 0, 0.05);

  return fin(g);
}
