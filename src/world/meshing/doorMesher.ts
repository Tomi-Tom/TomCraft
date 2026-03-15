import { BlockFace, FACE_LIGHT } from '../block/blockFace';
import { isClosedDoor } from '../block/blockRegistry';
import { BlockType } from '../block/blockType';
import { type MeshBuffers, FACE_UVS, emitFaceIndices } from './meshBuffers';

const THICK = 0.15;

/** Closed-door slab verts: thin slab on the front face (z=0..THICK). */
/* prettier-ignore */
const CLOSED_FACES: [BlockFace, number[][]][] = [
  [BlockFace.TOP,    [[0,1,THICK],[1,1,THICK],[1,1,0],[0,1,0]]],
  [BlockFace.BOTTOM, [[0,0,0],[1,0,0],[1,0,THICK],[0,0,THICK]]],
  [BlockFace.FRONT,  [[0,0,THICK],[1,0,THICK],[1,1,THICK],[0,1,THICK]]],
  [BlockFace.BACK,   [[1,0,0],[0,0,0],[0,1,0],[1,1,0]]],
  [BlockFace.LEFT,   [[0,0,0],[0,0,THICK],[0,1,THICK],[0,1,0]]],
  [BlockFace.RIGHT,  [[1,0,THICK],[1,0,0],[1,1,0],[1,1,THICK]]],
];

/** Open-door slab verts: thin slab on the left face (x=0..THICK). */
/* prettier-ignore */
const OPEN_FACES: [BlockFace, number[][]][] = [
  [BlockFace.TOP,    [[0,1,1],[THICK,1,1],[THICK,1,0],[0,1,0]]],
  [BlockFace.BOTTOM, [[0,0,0],[THICK,0,0],[THICK,0,1],[0,0,1]]],
  [BlockFace.FRONT,  [[0,0,1],[THICK,0,1],[THICK,1,1],[0,1,1]]],
  [BlockFace.BACK,   [[THICK,0,0],[0,0,0],[0,1,0],[THICK,1,0]]],
  [BlockFace.LEFT,   [[0,0,0],[0,0,1],[0,1,1],[0,1,0]]],
  [BlockFace.RIGHT,  [[THICK,0,1],[THICK,0,0],[THICK,1,0],[THICK,1,1]]],
];

/** Rotate a vertex around the block center (0.5, y, 0.5) by rot * 90 degrees. */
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

/** Emit all 6 faces of a thin door slab with rotation applied. */
export function emitDoorFaces(
  buf: MeshBuffers,
  x: number,
  y: number,
  z: number,
  block: BlockType,
  rotation: number,
): void {
  const faces = isClosedDoor(block) ? CLOSED_FACES : OPEN_FACES;
  for (const [face, baseVerts] of faces) {
    const verts = baseVerts.map((v) => rotateVert(v, rotation));
    emitDoorVerts(buf, x, y, z, face, verts);
    emitFaceIndices(buf, [1, 1, 1, 1], block, face);
  }
}

/** Write 4 vertices for a door face into the mesh buffers. */
function emitDoorVerts(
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
    buf.normals[vi * 3] = 0;
    buf.normals[vi * 3 + 1] = 0;
    buf.normals[vi * 3 + 2] = 0;
    buf.uvs[vi * 2] = FACE_UVS[i][0];
    buf.uvs[vi * 2 + 1] = FACE_UVS[i][1];
    buf.colors[vi * 3] = light;
    buf.colors[vi * 3 + 1] = light;
    buf.colors[vi * 3 + 2] = light;
    buf.aoArr[vi] = 1;
  }
}
