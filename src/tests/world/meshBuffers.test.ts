/**
 * Phase 7.A — coverage for mesh buffer allocation and per-face emission.
 * Pins capacity invariants, vc/ic counter advances, AO-driven quad flip,
 * and per-vertex attribute writes.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  acquireMeshBuffers,
  clearMeshBufferPool,
  createMeshBuffers,
  emitFaceVerts,
  emitFaceIndices,
  ensureVertCapacity,
  extractGeometry,
  resetMeshBuffers,
  vertCapacity,
  FACE_UVS,
} from '../../world/meshing/meshBuffers';
import { BlockFace, FACE_NORMALS, FACE_LIGHT } from '../../world/block/blockFace';
import { BlockType } from '../../world/block/blockType';

const FACE_VERTS_TOP: number[][] = [
  [0, 1, 0],
  [1, 1, 0],
  [1, 1, 1],
  [0, 1, 1],
];

describe('createMeshBuffers', () => {
  it('allocates typed arrays consistent with the requested vert capacity', () => {
    const capacity = 128;
    const buf = createMeshBuffers(capacity);
    expect(buf.positions).toBeInstanceOf(Float32Array);
    expect(buf.normals).toBeInstanceOf(Float32Array);
    expect(buf.uvs).toBeInstanceOf(Float32Array);
    expect(buf.colors).toBeInstanceOf(Float32Array);
    expect(buf.aoArr).toBeInstanceOf(Float32Array);
    expect(buf.lightArr).toBeInstanceOf(Float32Array);
    expect(buf.animTypes).toBeInstanceOf(Float32Array);
    expect(buf.tileIndices).toBeInstanceOf(Float32Array);
    expect(buf.indices).toBeInstanceOf(Uint32Array);

    expect(vertCapacity(buf)).toBe(capacity);
    expect(buf.positions.length).toBe(capacity * 3);
    expect(buf.normals.length).toBe(capacity * 3);
    expect(buf.uvs.length).toBe(capacity * 2);
    expect(buf.colors.length).toBe(capacity * 3);
    expect(buf.aoArr.length).toBe(capacity);
    expect(buf.lightArr.length).toBe(capacity);
    expect(buf.animTypes.length).toBe(capacity);
    expect(buf.tileIndices.length).toBe(capacity);
    // 6 indices per 4 verts, so 2 per vert is a safe upper bound.
    expect(buf.indices.length).toBeGreaterThanOrEqual(Math.ceil((capacity / 4) * 6));
  });

  it('defaults to a capacity far below the worst-case chunk size', () => {
    // The old implementation allocated 16*16*64*24 verts (~26 MB) per call.
    // Buffers now start small and grow, which is what keeps the heap flat.
    const buf = createMeshBuffers();
    expect(vertCapacity(buf)).toBeLessThan(16 * 16 * 64 * 24);
    expect(buf.positions.byteLength).toBeLessThan(4 * 1024 * 1024);
  });

  it('starts with vc=0 and ic=0 (length cursors, not capacity)', () => {
    const buf = createMeshBuffers();
    expect(buf.vc).toBe(0);
    expect(buf.ic).toBe(0);
  });

  it('returns a fresh independent buffer each call', () => {
    const a = createMeshBuffers();
    const b = createMeshBuffers();
    expect(a).not.toBe(b);
    expect(a.positions).not.toBe(b.positions);
    a.positions[0] = 42;
    expect(b.positions[0]).toBe(0);
  });
});

describe('ensureVertCapacity', () => {
  it('is a no-op while the requested verts still fit', () => {
    const buf = createMeshBuffers(64);
    const before = buf.positions;
    ensureVertCapacity(buf, 64);
    expect(buf.positions).toBe(before);
    expect(vertCapacity(buf)).toBe(64);
  });

  it('grows every attribute array and preserves written data', () => {
    const buf = createMeshBuffers(4);
    emitFaceVerts(buf, 1, 2, 3, BlockFace.TOP, [0.25, 0.5, 0.75, 1], FACE_VERTS_TOP, 15, 3);
    emitFaceIndices(buf, [0, 0, 0, 0], BlockType.STONE, BlockFace.TOP);

    ensureVertCapacity(buf, 100);

    expect(vertCapacity(buf)).toBeGreaterThanOrEqual(104);
    expect(buf.positions.length).toBe(vertCapacity(buf) * 3);
    expect(buf.uvs.length).toBe(vertCapacity(buf) * 2);
    // Data written before the growth survived the copy.
    expect(buf.positions[0]).toBe(1);
    expect(buf.positions[1]).toBe(3);
    expect(buf.aoArr[0]).toBe(0.25);
    expect(buf.animTypes[3]).toBe(3);
    expect(buf.indices[1]).toBe(1);
    expect(buf.vc).toBe(4);
    expect(buf.ic).toBe(6);
  });

  it('grows on demand from the emit helpers, so meshers never overflow', () => {
    const buf = createMeshBuffers(4);
    for (let i = 0; i < 50; i++) {
      emitFaceVerts(buf, i, 0, 0, BlockFace.TOP, [1, 1, 1, 1], FACE_VERTS_TOP);
      emitFaceIndices(buf, [1, 1, 1, 1], BlockType.STONE, BlockFace.TOP);
    }
    expect(buf.vc).toBe(200);
    expect(buf.ic).toBe(300);
    expect(buf.positions[49 * 4 * 3]).toBe(49);
  });
});

describe('resetMeshBuffers', () => {
  it('rewinds the cursors but keeps the allocated capacity', () => {
    const buf = createMeshBuffers(64);
    emitFaceVerts(buf, 0, 0, 0, BlockFace.TOP, [1, 1, 1, 1], FACE_VERTS_TOP);
    emitFaceIndices(buf, [1, 1, 1, 1], BlockType.STONE, BlockFace.TOP);
    const arrays = buf.positions;

    resetMeshBuffers(buf);

    expect(buf.vc).toBe(0);
    expect(buf.ic).toBe(0);
    expect(buf.positions).toBe(arrays);
    expect(vertCapacity(buf)).toBe(64);
  });
});

describe('extractGeometry', () => {
  it('returns tightly-sized arrays matching the written range', () => {
    const buf = createMeshBuffers(64);
    emitFaceVerts(buf, 5, 6, 7, BlockFace.TOP, [1, 1, 1, 1], FACE_VERTS_TOP, 15, 1);
    emitFaceIndices(buf, [1, 1, 1, 1], BlockType.STONE, BlockFace.TOP);

    const geo = extractGeometry(buf);

    expect(geo.vertCount).toBe(4);
    expect(geo.indexCount).toBe(6);
    expect(geo.positions.length).toBe(12);
    expect(geo.uvs.length).toBe(8);
    expect(geo.ao.length).toBe(4);
    expect(geo.indices.length).toBe(6);
  });

  it('copies rather than views, so reusing the buffers cannot corrupt it', () => {
    const buf = createMeshBuffers(64);
    emitFaceVerts(buf, 5, 6, 7, BlockFace.TOP, [1, 1, 1, 1], FACE_VERTS_TOP);
    emitFaceIndices(buf, [1, 1, 1, 1], BlockType.STONE, BlockFace.TOP);
    const geo = extractGeometry(buf);
    const snapshot = Array.from(geo.positions);

    // Reuse the very same buffers for another mesh.
    resetMeshBuffers(buf);
    emitFaceVerts(buf, 99, 99, 99, BlockFace.TOP, [0, 0, 0, 0], FACE_VERTS_TOP);
    emitFaceIndices(buf, [0, 0, 0, 0], BlockType.STONE, BlockFace.TOP);

    expect(Array.from(geo.positions)).toEqual(snapshot);
    // A view would keep the 26 MB parent alive; a copy is exactly its own size.
    expect(geo.positions.buffer.byteLength).toBe(geo.positions.byteLength);
  });
});

describe('acquireMeshBuffers', () => {
  it('hands back the same reset buffers for a given key', () => {
    clearMeshBufferPool();
    const first = acquireMeshBuffers('test.key');
    emitFaceVerts(first, 0, 0, 0, BlockFace.TOP, [1, 1, 1, 1], FACE_VERTS_TOP);
    emitFaceIndices(first, [1, 1, 1, 1], BlockType.STONE, BlockFace.TOP);
    expect(first.vc).toBe(4);

    const second = acquireMeshBuffers('test.key');

    expect(second).toBe(first);
    expect(second.vc).toBe(0);
    expect(second.ic).toBe(0);
  });

  it('keeps distinct keys isolated so nested meshers never share buffers', () => {
    clearMeshBufferPool();
    const opaque = acquireMeshBuffers('test.opaque');
    const water = acquireMeshBuffers('test.water');
    expect(opaque).not.toBe(water);
    expect(opaque.positions).not.toBe(water.positions);
  });

  it('drops pooled buffers on clear', () => {
    clearMeshBufferPool();
    const before = acquireMeshBuffers('test.key');
    clearMeshBufferPool();
    expect(acquireMeshBuffers('test.key')).not.toBe(before);
  });
});

describe('FACE_UVS', () => {
  it('has 4 corner UV pairs in [0,1]', () => {
    expect(FACE_UVS.length).toBe(4);
    for (const uv of FACE_UVS) {
      expect(uv.length).toBe(2);
      expect(uv[0]).toBeGreaterThanOrEqual(0);
      expect(uv[0]).toBeLessThanOrEqual(1);
      expect(uv[1]).toBeGreaterThanOrEqual(0);
      expect(uv[1]).toBeLessThanOrEqual(1);
    }
  });
});

describe('emitFaceVerts', () => {
  it('writes 4 vertices worth of position/normal/uv/color/ao/light/anim at vc offset', () => {
    const buf = createMeshBuffers();
    const ao = [0.25, 0.5, 0.75, 1.0];
    emitFaceVerts(buf, 2, 3, 4, BlockFace.TOP, ao, FACE_VERTS_TOP, 15, 7);

    // Positions: x+v[0], y+v[1], z+v[2]
    expect(buf.positions[0]).toBe(2 + 0);
    expect(buf.positions[1]).toBe(3 + 1);
    expect(buf.positions[2]).toBe(4 + 0);
    expect(buf.positions[3]).toBe(2 + 1);
    expect(buf.positions[6]).toBe(2 + 1);
    expect(buf.positions[8]).toBe(4 + 1);

    // Normal for TOP is (0,1,0), repeated 4x
    const n = FACE_NORMALS[BlockFace.TOP];
    for (let i = 0; i < 4; i++) {
      expect(buf.normals[i * 3]).toBe(n[0]);
      expect(buf.normals[i * 3 + 1]).toBe(n[1]);
      expect(buf.normals[i * 3 + 2]).toBe(n[2]);
    }

    // UVs match FACE_UVS table
    for (let i = 0; i < 4; i++) {
      expect(buf.uvs[i * 2]).toBe(FACE_UVS[i][0]);
      expect(buf.uvs[i * 2 + 1]).toBe(FACE_UVS[i][1]);
    }

    // Colors = face light value (TOP = 1.0), in all three channels
    const light = FACE_LIGHT[BlockFace.TOP];
    for (let i = 0; i < 4; i++) {
      expect(buf.colors[i * 3]).toBe(light);
      expect(buf.colors[i * 3 + 1]).toBe(light);
      expect(buf.colors[i * 3 + 2]).toBe(light);
    }

    // AO/light/anim per vertex
    expect(Array.from(buf.aoArr.slice(0, 4))).toEqual(ao);
    // blockLight=15 -> nl = 1.0
    expect(buf.lightArr[0]).toBe(1);
    expect(buf.lightArr[3]).toBe(1);
    expect(buf.animTypes[0]).toBe(7);
    expect(buf.animTypes[3]).toBe(7);
  });

  it('does not advance vc on its own (emitFaceIndices owns the bump)', () => {
    const buf = createMeshBuffers();
    emitFaceVerts(buf, 0, 0, 0, BlockFace.TOP, [1, 1, 1, 1], FACE_VERTS_TOP);
    expect(buf.vc).toBe(0);
    expect(buf.ic).toBe(0);
  });

  it('defaults blockLight=0 and animType=0 when omitted', () => {
    const buf = createMeshBuffers();
    emitFaceVerts(buf, 0, 0, 0, BlockFace.TOP, [0, 0, 0, 0], FACE_VERTS_TOP);
    expect(buf.lightArr[0]).toBe(0);
    expect(buf.animTypes[0]).toBe(0);
  });

  it('writes to the slot at current vc offset, not always at zero', () => {
    const buf = createMeshBuffers();
    // Simulate one face already emitted by manually advancing vc.
    buf.vc = 4;
    emitFaceVerts(buf, 1, 1, 1, BlockFace.BOTTOM, [0.5, 0.5, 0.5, 0.5], FACE_VERTS_TOP);
    // Slot 0..3 untouched
    expect(buf.positions[0]).toBe(0);
    // Slot 4 written
    expect(buf.positions[4 * 3 + 1]).toBe(1 + 1); // y + v[1] = 1 + 1
    expect(buf.aoArr[4]).toBe(0.5);
  });
});

describe('emitFaceIndices', () => {
  it('writes 6 indices in standard winding when AO does not flip', () => {
    const buf = createMeshBuffers();
    // AO equal on both diagonals => flip = (0+0 > 0+0) = false
    emitFaceIndices(buf, [0, 0, 0, 0], BlockType.STONE, BlockFace.TOP);
    expect(buf.indices[0]).toBe(0);
    expect(buf.indices[1]).toBe(1);
    expect(buf.indices[2]).toBe(2);
    expect(buf.indices[3]).toBe(0);
    expect(buf.indices[4]).toBe(2);
    expect(buf.indices[5]).toBe(3);
  });

  it('flips quad when ao[0]+ao[2] > ao[1]+ao[3] to hide AO seam', () => {
    const buf = createMeshBuffers();
    emitFaceIndices(buf, [1, 0, 1, 0], BlockType.STONE, BlockFace.TOP);
    expect(buf.indices[0]).toBe(1);
    expect(buf.indices[1]).toBe(2);
    expect(buf.indices[2]).toBe(0);
    expect(buf.indices[3]).toBe(2);
    expect(buf.indices[4]).toBe(3);
    expect(buf.indices[5]).toBe(0);
  });

  it('advances vc by 4 and ic by 6 per face', () => {
    const buf = createMeshBuffers();
    emitFaceIndices(buf, [0, 0, 0, 0], BlockType.STONE, BlockFace.TOP);
    expect(buf.vc).toBe(4);
    expect(buf.ic).toBe(6);
    emitFaceIndices(buf, [0, 0, 0, 0], BlockType.STONE, BlockFace.BOTTOM);
    expect(buf.vc).toBe(8);
    expect(buf.ic).toBe(12);
  });

  it('writes the same tile index to all 4 vertex tile slots', () => {
    const buf = createMeshBuffers();
    emitFaceIndices(buf, [0, 0, 0, 0], BlockType.STONE, BlockFace.TOP);
    const tile = buf.tileIndices[0];
    expect(buf.tileIndices[1]).toBe(tile);
    expect(buf.tileIndices[2]).toBe(tile);
    expect(buf.tileIndices[3]).toBe(tile);
  });

  it('emits subsequent faces at advancing index offsets', () => {
    const buf = createMeshBuffers();
    emitFaceIndices(buf, [0, 0, 0, 0], BlockType.STONE, BlockFace.TOP);
    emitFaceIndices(buf, [0, 0, 0, 0], BlockType.STONE, BlockFace.BOTTOM);
    // Second face should reference verts 4..7
    expect(buf.indices[6]).toBe(4);
    expect(buf.indices[7]).toBe(5);
    expect(buf.indices[8]).toBe(6);
    expect(buf.indices[9]).toBe(4);
    expect(buf.indices[10]).toBe(6);
    expect(buf.indices[11]).toBe(7);
  });
});

describe('emitFaceVerts + emitFaceIndices integration', () => {
  it('produces a coherent quad: 4 verts, 6 indices, vc=4, ic=6', () => {
    const buf = createMeshBuffers();
    emitFaceVerts(buf, 0, 0, 0, BlockFace.TOP, [1, 1, 1, 1], FACE_VERTS_TOP, 15);
    emitFaceIndices(buf, [1, 1, 1, 1], BlockType.GRASS, BlockFace.TOP);
    expect(buf.vc).toBe(4);
    expect(buf.ic).toBe(6);
    // All 6 indices should reference verts in [0..3]
    for (let i = 0; i < 6; i++) {
      expect(buf.indices[i]).toBeGreaterThanOrEqual(0);
      expect(buf.indices[i]).toBeLessThan(4);
    }
  });
});
