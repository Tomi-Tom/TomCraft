import { BlockFace, FACE_LIGHT } from '../block/blockFace';
import { isDoor, isClosedDoor } from '../block/blockRegistry';
import { BlockType } from '../block/blockType';
import { type MeshBuffers, FACE_UVS, emitFaceIndices } from './meshBuffers';
import { getBlockRotation } from '../block/blockMeta';
import type { Chunk } from '../chunk/chunk';

// ─── Geometry definitions ────────────────────────────────────────────────────

type FaceDef = [BlockFace, number[][]];
const T = 0.15; // door thickness
const I = 0.125; // inset for cactus/fence
const LT = 0.1; // ladder/lantern thickness

/* prettier-ignore */
const DOOR_CLOSED: FaceDef[] = [
  [BlockFace.TOP,[[0,1,T],[1,1,T],[1,1,0],[0,1,0]]],[BlockFace.BOTTOM,[[0,0,0],[1,0,0],[1,0,T],[0,0,T]]],
  [BlockFace.FRONT,[[0,0,T],[1,0,T],[1,1,T],[0,1,T]]],[BlockFace.BACK,[[1,0,0],[0,0,0],[0,1,0],[1,1,0]]],
  [BlockFace.LEFT,[[0,0,0],[0,0,T],[0,1,T],[0,1,0]]],[BlockFace.RIGHT,[[1,0,T],[1,0,0],[1,1,0],[1,1,T]]],
];
/* prettier-ignore */
const DOOR_OPEN: FaceDef[] = [
  [BlockFace.TOP,[[0,1,1],[T,1,1],[T,1,0],[0,1,0]]],[BlockFace.BOTTOM,[[0,0,0],[T,0,0],[T,0,1],[0,0,1]]],
  [BlockFace.FRONT,[[0,0,1],[T,0,1],[T,1,1],[0,1,1]]],[BlockFace.BACK,[[T,0,0],[0,0,0],[0,1,0],[T,1,0]]],
  [BlockFace.LEFT,[[0,0,0],[0,0,1],[0,1,1],[0,1,0]]],[BlockFace.RIGHT,[[T,0,1],[T,0,0],[T,1,0],[T,1,1]]],
];
/* prettier-ignore — Cactus: slightly inset on all sides */
const CACTUS_FACES: FaceDef[] = [
  [
    BlockFace.TOP,
    [
      [I, 1, 1 - I],
      [1 - I, 1, 1 - I],
      [1 - I, 1, I],
      [I, 1, I],
    ],
  ],
  [
    BlockFace.BOTTOM,
    [
      [I, 0, I],
      [1 - I, 0, I],
      [1 - I, 0, 1 - I],
      [I, 0, 1 - I],
    ],
  ],
  [
    BlockFace.FRONT,
    [
      [I, 0, 1 - I],
      [1 - I, 0, 1 - I],
      [1 - I, 1, 1 - I],
      [I, 1, 1 - I],
    ],
  ],
  [
    BlockFace.BACK,
    [
      [1 - I, 0, I],
      [I, 0, I],
      [I, 1, I],
      [1 - I, 1, I],
    ],
  ],
  [
    BlockFace.LEFT,
    [
      [I, 0, I],
      [I, 0, 1 - I],
      [I, 1, 1 - I],
      [I, 1, I],
    ],
  ],
  [
    BlockFace.RIGHT,
    [
      [1 - I, 0, 1 - I],
      [1 - I, 0, I],
      [1 - I, 1, I],
      [1 - I, 1, 1 - I],
    ],
  ],
];
/* prettier-ignore — Ladder: thin slab on back wall */
const LADDER_FACES: FaceDef[] = [
  [
    BlockFace.TOP,
    [
      [0, 1, LT],
      [1, 1, LT],
      [1, 1, 0],
      [0, 1, 0],
    ],
  ],
  [
    BlockFace.BOTTOM,
    [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, LT],
      [0, 0, LT],
    ],
  ],
  [
    BlockFace.FRONT,
    [
      [0, 0, LT],
      [1, 0, LT],
      [1, 1, LT],
      [0, 1, LT],
    ],
  ],
  [
    BlockFace.BACK,
    [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
  ],
  [
    BlockFace.LEFT,
    [
      [0, 0, 0],
      [0, 0, LT],
      [0, 1, LT],
      [0, 1, 0],
    ],
  ],
  [
    BlockFace.RIGHT,
    [
      [1, 0, LT],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, LT],
    ],
  ],
];
/* prettier-ignore — Lantern: small centered box (0.25-0.75 on X/Z, 0-0.6 on Y) */
const LS = 0.25,
  LE = 0.75,
  LH = 0.6;
const LANTERN_FACES: FaceDef[] = [
  [
    BlockFace.TOP,
    [
      [LS, LH, LE],
      [LE, LH, LE],
      [LE, LH, LS],
      [LS, LH, LS],
    ],
  ],
  [
    BlockFace.BOTTOM,
    [
      [LS, 0, LS],
      [LE, 0, LS],
      [LE, 0, LE],
      [LS, 0, LE],
    ],
  ],
  [
    BlockFace.FRONT,
    [
      [LS, 0, LE],
      [LE, 0, LE],
      [LE, LH, LE],
      [LS, LH, LE],
    ],
  ],
  [
    BlockFace.BACK,
    [
      [LE, 0, LS],
      [LS, 0, LS],
      [LS, LH, LS],
      [LE, LH, LS],
    ],
  ],
  [
    BlockFace.LEFT,
    [
      [LS, 0, LS],
      [LS, 0, LE],
      [LS, LH, LE],
      [LS, LH, LS],
    ],
  ],
  [
    BlockFace.RIGHT,
    [
      [LE, 0, LE],
      [LE, 0, LS],
      [LE, LH, LS],
      [LE, LH, LE],
    ],
  ],
];
/* prettier-ignore — Fence: thin post in center (0.375-0.625 on X/Z) */
const FS = 0.375,
  FE = 0.625;
const FENCE_FACES: FaceDef[] = [
  [
    BlockFace.TOP,
    [
      [FS, 1, FE],
      [FE, 1, FE],
      [FE, 1, FS],
      [FS, 1, FS],
    ],
  ],
  [
    BlockFace.BOTTOM,
    [
      [FS, 0, FS],
      [FE, 0, FS],
      [FE, 0, FE],
      [FS, 0, FE],
    ],
  ],
  [
    BlockFace.FRONT,
    [
      [FS, 0, FE],
      [FE, 0, FE],
      [FE, 1, FE],
      [FS, 1, FE],
    ],
  ],
  [
    BlockFace.BACK,
    [
      [FE, 0, FS],
      [FS, 0, FS],
      [FS, 1, FS],
      [FE, 1, FS],
    ],
  ],
  [
    BlockFace.LEFT,
    [
      [FS, 0, FS],
      [FS, 0, FE],
      [FS, 1, FE],
      [FS, 1, FS],
    ],
  ],
  [
    BlockFace.RIGHT,
    [
      [FE, 0, FE],
      [FE, 0, FS],
      [FE, 1, FS],
      [FE, 1, FE],
    ],
  ],
];

// ─── Public API ──────────────────────────────────────────────────────────────

/** Returns true if this block has custom (non-cube) geometry. */
export function hasCustomGeometry(block: BlockType): boolean {
  return (
    isDoor(block) ||
    block === BlockType.CACTUS ||
    block === BlockType.LADDER ||
    block === BlockType.LANTERN ||
    block === BlockType.FENCE
  );
}

/** Emit custom geometry faces for a non-cube block. */
export function emitCustomBlock(
  buf: MeshBuffers,
  x: number,
  y: number,
  z: number,
  block: BlockType,
  chunk: Chunk,
): void {
  const faces = getCustomFaces(block);
  const rot = isDoor(block) ? getBlockRotation(chunk, x, y, z) : 0;
  for (const [face, baseVerts] of faces) {
    const verts = rot > 0 ? baseVerts.map((v) => rotateVert(v, rot)) : baseVerts;
    emitVerts(buf, x, y, z, face, verts);
    emitFaceIndices(buf, [1, 1, 1, 1], block, face);
  }
}

function getCustomFaces(block: BlockType): FaceDef[] {
  if (isDoor(block)) return isClosedDoor(block) ? DOOR_CLOSED : DOOR_OPEN;
  if (block === BlockType.CACTUS) return CACTUS_FACES;
  if (block === BlockType.LADDER) return LADDER_FACES;
  if (block === BlockType.LANTERN) return LANTERN_FACES;
  return FENCE_FACES;
}

function rotateVert(v: number[], rot: number): number[] {
  if (rot === 0) return v;
  let vx = v[0] - 0.5,
    vz = v[2] - 0.5;
  for (let i = 0; i < rot; i++) {
    const tmp = vx;
    vx = -vz;
    vz = tmp;
  }
  return [vx + 0.5, v[1], vz + 0.5];
}

function emitVerts(
  buf: MeshBuffers,
  x: number,
  y: number,
  z: number,
  face: BlockFace,
  verts: number[][],
): void {
  const light = FACE_LIGHT[face];
  const { vc } = buf;
  for (let i = 0; i < 4; i++) {
    const vi = vc + i;
    buf.positions[vi * 3] = x + verts[i][0];
    buf.positions[vi * 3 + 1] = y + verts[i][1];
    buf.positions[vi * 3 + 2] = z + verts[i][2];
    buf.normals[vi * 3] = buf.normals[vi * 3 + 1] = buf.normals[vi * 3 + 2] = 0;
    buf.uvs[vi * 2] = FACE_UVS[i][0];
    buf.uvs[vi * 2 + 1] = FACE_UVS[i][1];
    buf.colors[vi * 3] = buf.colors[vi * 3 + 1] = buf.colors[vi * 3 + 2] = light;
    buf.aoArr[vi] = 1;
  }
}
