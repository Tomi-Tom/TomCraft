import * as THREE from 'three';
import type { World } from '../engine/world';
import type { Chunk } from '../engine/chunk';
import { CHUNK_WIDTH, CHUNK_DEPTH } from '../engine/chunk';
import { buildChunkMesh, type ChunkNeighbors } from '../engine/mesher';


export interface RaycastHit {
  x: number; y: number; z: number;   // block position (integer)
  nx: number; ny: number; nz: number; // face normal  (+/-1)
}

const MAX_DIRTY_PER_FRAME = 4;

// ─── Shaders ──────────────────────────────────────────────────────────────────
//
// Custom ShaderMaterial that supports two rendering modes per vertex:
//   tileIndex >= 0  → sample atlas, multiply by light factor stored in color.r
//   tileIndex <  0  → use vertex color directly (baked solid color × light)
//
// Fog is computed manually (linear, same parameters as scene.fog).

const VERT = /* glsl */`
attribute vec3  color;
attribute vec2  tileUV;
attribute float tileIndex;

varying vec3  vColor;
varying vec2  vTileUV;
varying float vTileIndex;
varying float vFogDepth;

void main() {
  vColor      = color;
  vTileUV     = tileUV;
  vTileIndex  = tileIndex;

  vec4 mv     = modelViewMatrix * vec4(position, 1.0);
  vFogDepth   = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */`
precision mediump float;

uniform sampler2D uAtlas;
uniform vec3      uFogColor;
uniform float     uFogNear;
uniform float     uFogFar;

varying vec3  vColor;
varying vec2  vTileUV;
varying float vTileIndex;
varying float vFogDepth;

void main() {
  vec4 baseColor;

  if (vTileIndex < 0.0) {
    // Vertex-color path — no atlas lookup.
    baseColor = vec4(vColor, 1.0);

  } else {
    // Atlas path.
    // Atlas is 8×5 tiles (128×80 px).  UV convention: (0,0) = top-left of canvas
    // (flipY=false), so tile (col, row) occupies:
    //   u ∈ [col/8, (col+1)/8],  v ∈ [row/5, (row+1)/5]
    float idx = floor(vTileIndex + 0.5);
    float col = mod(idx, 8.0);
    float row = floor(idx / 8.0);

    // fract() tiles the texture every 1 block across greedy-merged quads.
    vec2 uv       = fract(vTileUV);
    vec2 atlasUV  = vec2((col + uv.x) / 8.0, (row + uv.y) / 5.0);
    vec4 texel    = texture2D(uAtlas, atlasUV);

    // Discard fully transparent pixels (leaves holes).
    if (texel.a < 0.1) discard;

    // vColor.r = light factor (lm) baked per face axis/direction.
    baseColor = vec4(texel.rgb * vColor.r, 1.0);
  }

  // Linear fog — matches scene.fog parameters.
  float fogFactor = clamp((vFogDepth - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
  gl_FragColor = vec4(mix(baseColor.rgb, uFogColor, fogFactor), baseColor.a);
}
`;

// ─── Renderer ─────────────────────────────────────────────────────────────────

export class Renderer {
  private readonly gl:           THREE.WebGLRenderer;
  private readonly scene:        THREE.Scene;
  private readonly material:     THREE.ShaderMaterial;
  private readonly highlight:    THREE.Mesh;
  private readonly breakOverlay: THREE.Mesh;
  private readonly frustum   = new THREE.Frustum();
  private readonly projMat   = new THREE.Matrix4();

  constructor(
    canvas: HTMLCanvasElement,
    private readonly world: World,
    atlas: THREE.CanvasTexture,
  ) {
    // ── WebGL renderer ─────────────────────────────────────────────────────────
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.gl.setSize(window.innerWidth, window.innerHeight);
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.gl.setClearColor(0x87ceeb);
    window.addEventListener('resize', () => this.gl.setSize(window.innerWidth, window.innerHeight));

    // ── Scene ─────────────────────────────────────────────────────────────────
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x87ceeb, 60, 130);

    // ── Shared chunk material ──────────────────────────────────────────────────
    // Custom shader handles both textured (atlas) and vertex-colored blocks.
    // Fog and lighting are computed in the fragment shader.
    this.material = new THREE.ShaderMaterial({
      vertexShader:   VERT,
      fragmentShader: FRAG,
      uniforms: {
        uAtlas:   { value: atlas },
        uFogColor: { value: new THREE.Color(0x87ceeb) },
        uFogNear:  { value: 60 },
        uFogFar:   { value: 130 },
      },
      side:        THREE.FrontSide,
      transparent: true,  // needed for discard (leaves) alpha blending
      depthWrite:  true,
    });

    // ── Block highlight (wireframe) ────────────────────────────────────────────
    const hlGeo = new THREE.BoxGeometry(1.002, 1.002, 1.002);
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true });
    this.highlight = new THREE.Mesh(hlGeo, hlMat);
    this.highlight.visible = false;
    this.scene.add(this.highlight);

    // ── Break overlay ──────────────────────────────────────────────────────────
    const brGeo = new THREE.BoxGeometry(1.004, 1.004, 1.004);
    const brMat = new THREE.MeshBasicMaterial({
      color:       0x000000,
      transparent: true,
      opacity:     0,
      depthWrite:  false,
    });
    this.breakOverlay = new THREE.Mesh(brGeo, brMat);
    this.breakOverlay.visible = false;
    this.scene.add(this.breakOverlay);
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
      if (this.world.isTargetable(x, y, z)) return { x, y, z, nx, ny, nz };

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

  get threeScene(): THREE.Scene { return this.scene; }

  setHighlight(hit: RaycastHit | null, progress = 0): void {
    if (hit) {
      this.highlight.visible = true;
      this.highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);

      const mat = this.highlight.material as THREE.MeshBasicMaterial;
      mat.color.setRGB(1, Math.max(0, 1 - progress * 1.6), 0);

      const show = progress > 0.01;
      this.breakOverlay.visible = show;
      if (show) {
        this.breakOverlay.position.copy(this.highlight.position);
        (this.breakOverlay.material as THREE.MeshBasicMaterial).opacity = progress * 0.5;
      }
    } else {
      this.highlight.visible    = false;
      this.breakOverlay.visible = false;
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
    this.projMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projMat);

    let rebuilt = 0;

    this.world.forEachChunk(chunk => {
      if (rebuilt >= MAX_DIRTY_PER_FRAME) return;
      if (chunk.isDirty && this.frustum.intersectsBox(chunk.boundingBox)) {
        this.rebuildMesh(chunk);
        rebuilt++;
      }
    });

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

    if (chunk.mesh) {
      this.scene.remove(chunk.mesh);
      chunk.mesh.geometry.dispose();
      chunk.mesh = null;
    }

    const data = buildChunkMesh(chunk, neighbors);
    chunk.isDirty = false;

    if (!data) return;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',   new THREE.BufferAttribute(data.positions,   3));
    geo.setAttribute('normal',     new THREE.BufferAttribute(data.normals,     3));
    geo.setAttribute('color',      new THREE.BufferAttribute(data.colors,      3));
    geo.setAttribute('tileUV',     new THREE.BufferAttribute(data.tileUVs,     2));
    geo.setAttribute('tileIndex',  new THREE.BufferAttribute(data.tileIndices, 1));
    geo.setIndex(new THREE.BufferAttribute(data.indices, 1));

    const mesh = new THREE.Mesh(geo, this.material);
    mesh.position.set(cx * CHUNK_WIDTH, 0, cz * CHUNK_DEPTH);
    mesh.frustumCulled = false;

    chunk.mesh = mesh;
    this.scene.add(mesh);
  }
}
