/**
 * @file enderDragonMesh.ts
 * @description Stylized ender dragon boss mesh: body, neck, horned head, glowing eyes, wings and tail
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import { darken, geo, mat, fin } from './shared';

/**
 * Ender Dragon mesh (P3-4).
 *
 * Vanilla ender dragon is a large black flying boss. This builder is a
 * best-effort stylized silhouette: an elongated body, a head with glowing
 * purple eyes, two flat wings (box slabs), and a tapering tail. Centered at
 * the origin, body axis along +Z (head forward at -Z to match other mobs
 * whose "front" faces -Z in this codebase — see buildEnderman/buildGhost).
 *
 * Uses the shared `mat()`/`geo()`/`fin()` helpers for consistency with the
 * other mob builders (MeshLambertMaterial, castShadow on all meshes).
 */

const BODY_COLOR = 0x1a0a2a; // noir violacé
const BELLY_COLOR = 0x2a1a3a; // légèrement plus clair pour le ventre
const EYE_GLOW = 0xaa00ff; // violet magique (même teinte que les yeux d'enderman)
const WING_MEMBRANE = 0x120620; // ailes plus sombres que le corps

// Dimensions approximatives (le preset PRESETS.ender_dragon = 16x8).
const BODY_LEN = 6.0; // longueur du corps (axe Z)
const BODY_HEIGHT = 1.6;
const BODY_WIDTH = 1.4;
const HEAD_SIZE = 1.1;
const NECK_LEN = 1.6;
const NECK_THICK = 0.6;
const WING_SPAN = 7.0; // envergure totale d'une aile (axe X)
const WING_DEPTH = 2.2; // profondeur de l'aile (axe Z)
const WING_THICK = 0.18;
const TAIL_LEN = 3.5;
const TAIL_THICK = 0.7;

/** Couleur assombrie d'un facteur donné (helper local pour les nuances). */
function shade(c: number, f: number): number {
  return darken(c, f);
}

/** Ajoute une aile plate (boîte aplatie en Y) attachée au corps. */
function buildWing(side: 1 | -1): THREE.Group {
  const wing = new THREE.Group();
  wing.name = side === 1 ? 'wingR' : 'wingL';

  // Membrane principale — boîte large, fine en hauteur.
  const membrane = new THREE.Mesh(geo(WING_SPAN, WING_THICK, WING_DEPTH), mat(WING_MEMBRANE));
  // Pivot à la racine (côté corps) pour pouvoir battre l'aile plus tard.
  membrane.position.x = (WING_SPAN / 2) * side;
  wing.add(membrane);

  // Baguette d'avant (leading edge) légèrement plus épaisse et sombre.
  const edge = new THREE.Mesh(
    geo(WING_SPAN, WING_THICK * 1.6, WING_THICK * 1.2),
    mat(shade(WING_MEMBRANE, 0.7)),
  );
  edge.position.set((WING_SPAN / 2) * side, 0, -WING_DEPTH / 2);
  wing.add(edge);

  return wing;
}

/** Segments de queue dégressifs le long de -Z à l'arrière du corps. */
function buildTail(): THREE.Group {
  const tail = new THREE.Group();
  tail.name = 'tail';
  const segments = 4;
  const segLen = TAIL_LEN / segments;
  let z = 0;
  for (let i = 0; i < segments; i++) {
    const t = 1 - i / segments; // 1 -> 0
    const w = TAIL_THICK * t + 0.12;
    const seg = new THREE.Mesh(geo(w, w, segLen), mat(shade(BODY_COLOR, 0.85)));
    seg.position.set(0, 0, z - segLen / 2);
    tail.add(seg);
    z -= segLen;
  }
  // Pointe de queue (petite pyramide boîte).
  const tip = new THREE.Mesh(geo(0.14, 0.14, 0.3), mat(shade(BODY_COLOR, 0.7)));
  tip.position.set(0, 0, z - 0.15);
  tail.add(tip);
  return tail;
}

export function buildEnderDragon(_variant?: number): THREE.Group {
  const g = new THREE.Group();

  // Corps allongé (boîte principale, axe Z = longueur).
  const body = new THREE.Mesh(geo(BODY_WIDTH, BODY_HEIGHT, BODY_LEN), mat(BODY_COLOR));
  body.name = 'body';
  body.position.y = BODY_HEIGHT / 2;
  g.add(body);

  // Ventre légèrement plus clair (facette basse).
  const belly = new THREE.Mesh(geo(BODY_WIDTH * 0.8, 0.2, BODY_LEN * 0.9), mat(BELLY_COLOR));
  belly.position.set(0, 0.05, 0);
  g.add(belly);

  // Cou (cylindre boîte) reliant corps et tête, vers l'avant (-Z).
  const neck = new THREE.Mesh(geo(NECK_THICK, NECK_THICK, NECK_LEN), mat(BODY_COLOR));
  neck.name = 'neck';
  neck.position.set(0, BODY_HEIGHT * 0.6, -BODY_LEN / 2 - NECK_LEN / 2);
  // Inclinaison vers le haut à l'avant.
  neck.rotation.x = -0.35;
  g.add(neck);

  // Tête à l'avant.
  const headZ = -BODY_LEN / 2 - NECK_LEN;
  const headY = BODY_HEIGHT * 0.6 + Math.sin(-0.35) * -NECK_LEN * 0.5 + HEAD_SIZE / 2;
  const head = new THREE.Mesh(geo(HEAD_SIZE, HEAD_SIZE * 0.8, HEAD_SIZE * 1.2), mat(BODY_COLOR));
  head.name = 'head';
  head.position.set(0, headY, headZ);
  g.add(head);

  // Muse (avant de la tête, plus basse).
  const snout = new THREE.Mesh(
    geo(HEAD_SIZE * 0.7, HEAD_SIZE * 0.5, HEAD_SIZE * 0.6),
    mat(shade(BODY_COLOR, 0.9)),
  );
  snout.position.set(0, headY - HEAD_SIZE * 0.15, headZ - HEAD_SIZE * 0.8);
  g.add(snout);

  // Cornes (deux petits cônes-boîtes pointant vers l'arrière).
  const hornMat = mat(shade(BODY_COLOR, 0.6));
  for (const sx of [-1, 1] as const) {
    const horn = new THREE.Mesh(geo(0.16, 0.5, 0.16), hornMat);
    horn.position.set(sx * HEAD_SIZE * 0.35, headY + HEAD_SIZE * 0.45, headZ + 0.2);
    horn.rotation.x = 0.5;
    g.add(horn);
  }

  // Yeux vioirs lumineux (un seul point lumineux par côté, style boss).
  const eyeMat = mat(EYE_GLOW);
  for (const sx of [-1, 1] as const) {
    const eye = new THREE.Mesh(geo(0.18, 0.18, 0.08), eyeMat);
    eye.position.set(sx * HEAD_SIZE * 0.3, headY + 0.05, headZ - HEAD_SIZE * 0.5);
    g.add(eye);
  }

  // Ailes (pivots attachés sur le dessus du corps, des deux côtés).
  const wingRootZ = 0.5;
  const wingRootY = BODY_HEIGHT * 0.7;
  const wingL = buildWing(-1);
  wingL.position.set(-BODY_WIDTH / 2, wingRootY, wingRootZ);
  g.add(wingL);
  const wingR = buildWing(1);
  wingR.position.set(BODY_WIDTH / 2, wingRootY, wingRootZ);
  g.add(wingR);

  // Queue à l'arrière (+Z).
  const tail = buildTail();
  tail.position.set(0, BODY_HEIGHT * 0.4, BODY_LEN / 2);
  g.add(tail);

  // Griffes/pattes arrière discrètes (le dragon vole, mais a des pattes).
  const legMat = mat(shade(BODY_COLOR, 0.7));
  for (const sx of [-1, 1] as const) {
    const leg = new THREE.Mesh(geo(0.3, 0.8, 0.4), legMat);
    leg.position.set(sx * 0.4, 0.4, BODY_LEN * 0.25);
    g.add(leg);
  }

  return fin(g);
}
