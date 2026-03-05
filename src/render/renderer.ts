import * as THREE from 'three';
import type { World } from '../engine/world';
import type { Chunk } from '../engine/chunk';
import { CHUNK_WIDTH, CHUNK_DEPTH } from '../engine/chunk';
import { buildChunkMesh, type ChunkNeighbors } from '../engine/mesher';

export interface RaycastHit {
  x: number; y: number; z: number;   // block position (integer)
  nx: number; ny: number; nz: number; // face normal  (+/-1)
}

const MAX_DIRTY_PER_FRAME = 4; // chunk meshes rebuilt per frame

export class Renderer {
  private readonly gl:       THREE.WebGLRenderer;
  private readonly scene:    THREE.Scene;
  private readonly material: THREE.MeshLambertMaterial;
  private readonly highlight: THREE.Mesh;
  private readonly frustum   = new THREE.Frustum();
  private readonly projMat   = new THREE.Matrix4();

  constructor(canvas: HTMLCanvasElement, private readonly world: World) {
    // ── Renderer ──────────────────────────────────────────────────────────────
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.gl.setSize(window.innerWidth, window.innerHeight);
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.gl.setClearColor(0x87ceeb);
    window.addEventListener('resize', () => this.gl.setSize(window.innerWidth, window.innerHeight));

    // ── Scene ─────────────────────────────────────────────────────────────────
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x87ceeb, 60, 130);

    const ambient = new THREE.AmbientLight(0xffffff, 0.45);
    const sun     = new THREE.DirectionalLight(0xffffff, 0.8);
    sun.position.set(0.6, 1, 0.4).normalize();
    this.scene.add(ambient, sun);

    // ── Shared chunk material — one material for all chunks ───────────────────
    this.material = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.FrontSide,
    });

    // ── Block highlight ───────────────────────────────────────────────────────
    const hlGeo = new THREE.BoxGeometry(1.002, 1.002, 1.002);
    const hlMat = new THREE.MeshBasicMaterial({ color: 0x000000, wireframe: true });
    this.highlight = new THREE.Mesh(hlGeo, hlMat);
    this.highlight.visible = false;
    this.scene.add(this.highlight);
  }

  // ── DDA voxel raycasting ───────────────────────────────────────────────────

  raycast(origin: THREE.Vector3, dir: THREE.Vector3, maxDist = 6): RaycastHit | null {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);

    const sx = dir.x > 0 ? 1 : -1;
    const sy = dir.y > 0 ? 1 : -1;
    const sz = dir.z > 0 ? 1 : -1;

    const tdx = Math.abs(1 / (dir.x || 1e-10));
    const tdy = Math.abs(1 / (dir.y || 1e-10));
    const tdz = Math.abs(1 / (dir.z || 1e-10));

    let tx = (sx > 0 ? x + 1 - origin.x : origin.x - x) * tdx;
    let ty = (sy > 0 ? y + 1 - origin.y : origin.y - y) * tdy;
    let tz = (sz > 0 ? z + 1 - origin.z : origin.z - z) * tdz;

    let nx = 0, ny = 0, nz = 0;
    let dist = 0;

    while (dist < maxDist) {
      if (this.world.isSolid(x, y, z)) return { x, y, z, nx, ny, nz };

      if (tx < ty && tx < tz) {
        x += sx; dist = tx; tx += tdx; nx = -sx; ny = 0; nz = 0;
      } else if (ty < tz) {
        y += sy; dist = ty; ty += tdy; nx = 0; ny = -sy; nz = 0;
      } else {
        z += sz; dist = tz; tz += tdz; nx = 0; ny = 0; nz = -sz;
      }
    }
    return null;
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  setHighlight(hit: RaycastHit | null): void {
    if (hit) {
      this.highlight.visible = true;
      this.highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    } else {
      this.highlight.visible = false;
    }
  }

  removeChunk(chunk: Chunk): void {
    if (chunk.mesh) {
      this.scene.remove(chunk.mesh);
      chunk.mesh.geometry.dispose();
      chunk.mesh = null;
    }
  }

  render(camera: THREE.PerspectiveCamera): void {
    // Update frustum for this frame.
    this.projMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projMat);

    let rebuilt = 0;

    // Priority 1: dirty chunks inside the frustum.
    this.world.forEachChunk(chunk => {
      if (rebuilt >= MAX_DIRTY_PER_FRAME) return;
      if (chunk.isDirty && this.frustum.intersectsBox(chunk.boundingBox)) {
        this.rebuildMesh(chunk);
        rebuilt++;
      }
    });

    // Priority 2: dirty chunks outside frustum (background rebuild).
    if (rebuilt < 2) {
      this.world.forEachChunk(chunk => {
        if (rebuilt >= 2) return;
        if (chunk.isDirty) { this.rebuildMesh(chunk); rebuilt++; }
      });
    }

    this.gl.render(this.scene, camera);
  }

  // ── Internal ───────────────────────────────────────────────────────────────

  private rebuildMesh(chunk: Chunk): void {
    const { cx, cz } = chunk;
    const neighbors: ChunkNeighbors = {
      px: this.world.getChunk(cx + 1, cz),
      nx: this.world.getChunk(cx - 1, cz),
      pz: this.world.getChunk(cx, cz + 1),
      nz: this.world.getChunk(cx, cz - 1),
    };

    // Dispose old geometry.
    if (chunk.mesh) {
      this.scene.remove(chunk.mesh);
      chunk.mesh.geometry.dispose();
      chunk.mesh = null;
    }

    const data = buildChunkMesh(chunk, neighbors);
    chunk.isDirty = false;

    if (!data) return; // chunk is all-air

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute('normal',   new THREE.BufferAttribute(data.normals,   3));
    geo.setAttribute('color',    new THREE.BufferAttribute(data.colors,    3));
    geo.setIndex(new THREE.BufferAttribute(data.indices, 1));

    const mesh = new THREE.Mesh(geo, this.material);
    // Vertices are in local chunk space (0..16); offset to world position.
    mesh.position.set(cx * CHUNK_WIDTH, 0, cz * CHUNK_DEPTH);
    mesh.frustumCulled = false; // we handle frustum culling manually above

    chunk.mesh = mesh;
    this.scene.add(mesh);
  }
}
