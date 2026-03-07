import * as THREE from 'three';
import type { World } from '../engine/world';
import type { Chunk } from '../engine/chunk';
import { CHUNK_WIDTH, CHUNK_DEPTH } from '../engine/chunk';
import { buildChunkMesh, type ChunkNeighbors } from '../engine/mesher';
import { BLOCKS_PER_ROW, N_BLOCK_ROWS, NET_COLS, NET_ROWS, FACES_PER_BLOCK } from './textureAtlas';


export interface RaycastHit {
  x: number; y: number; z: number;   // block position (integer)
  nx: number; ny: number; nz: number; // face normal  (+/-1)
}

const MAX_DIRTY_PER_FRAME = 4;

// ─── Shaders ──────────────────────────────────────────────────────────────────
//
// Custom ShaderMaterial for the world scene:
//   tileIndex >= 0  → atlas texture × dynamic sun/moon light
//   tileIndex <  0  → vertex colour × dynamic sun/moon light
//
// Lighting  — ambient + directional sun (dot product, modulated by uDaylight).
//             Moon provides a faint counter-contribution at night.
// Shadows   — Three.js PCF shadow maps via #include <shadowmap_pars_*>.
// Fog       — linear, same parameters as scene.fog.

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
uniform float     uDaylight;
// Cube-net atlas layout constants (set once, never change at runtime)
uniform float     uBlocksPerRow;   // cells per atlas row        (8)
uniform float     uBlockRows;      // atlas rows of cells        (4)
uniform float     uNetCols;        // face-columns per cell      (4)
uniform float     uNetRows;        // face-rows    per cell      (3)
uniform float     uFacesPerBlock;  // faces encoded in tileIndex (6)

varying vec3  vColor;
varying vec2  vTileUV;
varying float vTileIndex;
varying float vFogDepth;

void main() {
  // Day/night brightness: 5% at midnight, 100% at noon.
  float dayNight = mix(0.05, 1.0, uDaylight);

  vec4 baseColor;

  if (vTileIndex < 0.0) {
    // vColor = baked solid colour already multiplied by per-face lm factor.
    baseColor = vec4(vColor * dayNight, 1.0);

  } else {
    // Decode tileIndex = blockIdx * FACES_PER_BLOCK + faceIdx
    float ti       = floor(vTileIndex + 0.5);
    float blockIdx = floor(ti / uFacesPerBlock);
    float faceIdx  = mod(ti,  uFacesPerBlock);
    int   fi       = int(faceIdx + 0.5);

    // Cube-net position: (netCol, netRow) for each faceIdx
    //   0=top(1,0)  1=bottom(1,2)  2=front(1,1)
    //   3=back(3,1) 4=right(2,1)   5=left(0,1)
    float netCol, netRow;
    if      (fi == 0) { netCol = 1.0; netRow = 0.0; }
    else if (fi == 1) { netCol = 1.0; netRow = 2.0; }
    else if (fi == 2) { netCol = 1.0; netRow = 1.0; }
    else if (fi == 3) { netCol = 3.0; netRow = 1.0; }
    else if (fi == 4) { netCol = 2.0; netRow = 1.0; }
    else              { netCol = 0.0; netRow = 1.0; }

    // Block cell position in the atlas grid
    float cellCol = mod(blockIdx,         uBlocksPerRow);
    float cellRow = floor(blockIdx /      uBlocksPerRow);

    vec2  uv      = fract(vTileUV);
    float atlasW  = uBlocksPerRow * uNetCols;   // 32 face-tiles wide
    float atlasH  = uBlockRows    * uNetRows;   // 12 face-tiles tall
    vec2  atlasUV = vec2(
      (cellCol * uNetCols + netCol + uv.x) / atlasW,
      (cellRow * uNetRows + netRow + uv.y) / atlasH
    );
    vec4 texel   = texture2D(uAtlas, atlasUV);
    if (texel.a < 0.1) discard;
    // vColor.r = baked per-face directional lm [0.55..1.0].
    float light = clamp(vColor.r * dayNight, 0.0, 1.0);
    baseColor = vec4(texel.rgb * light, 1.0);
  }

  // Linear fog.
  float fogFactor = clamp((vFogDepth - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
  gl_FragColor = vec4(mix(baseColor.rgb, uFogColor, fogFactor), baseColor.a);
}
`;

// ─── Sky colour keyframes ─────────────────────────────────────────────────────
const SKY_NIGHT = new THREE.Color(0x02020e); // deep dark navy
const SKY_DUSK  = new THREE.Color(0xc05820); // warm orange
const SKY_DAY   = new THREE.Color(0x87ceeb); // clear blue

// ─── Renderer ─────────────────────────────────────────────────────────────────

interface CloudEntry {
  sprite: THREE.Sprite;
  angle:  number;  // current orbital angle (radians)
  speed:  number;  // radians per second
  dist:   number;  // horizontal distance from origin
  y:      number;  // vertical position in sky scene
}

export class Renderer {
  private readonly gl:           THREE.WebGLRenderer;
  private readonly scene:        THREE.Scene;
  private readonly skyScene:     THREE.Scene;
  private readonly skyCamera:    THREE.PerspectiveCamera;
  private readonly material:     THREE.ShaderMaterial;
  private readonly highlight:    THREE.Mesh;
  private readonly breakOverlay: THREE.Mesh;
  private readonly crackTextures: THREE.CanvasTexture[];
  private crackStage = -1;
  private readonly sunMesh:      THREE.Mesh;
  private readonly moonMesh:     THREE.Mesh;
  private readonly stars:        THREE.Points;
  private readonly clouds:       CloudEntry[];
  private readonly ambientLight: THREE.AmbientLight;
  private readonly sunLight:     THREE.DirectionalLight;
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
    this.gl.setClearColor(SKY_DAY);
    this.gl.autoClear       = false;  // we drive clearing manually
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type    = THREE.PCFSoftShadowMap;
    window.addEventListener('resize', () => {
      this.gl.setSize(window.innerWidth, window.innerHeight);
      this.skyCamera.aspect = window.innerWidth / window.innerHeight;
      this.skyCamera.updateProjectionMatrix();
    });

    // ── Sky scene (no fog — always drawn first, never fog-clipped) ────────────
    this.skyScene  = new THREE.Scene();
    this.skyCamera = new THREE.PerspectiveCamera(
      75, window.innerWidth / window.innerHeight, 0.1, 600,
    );

    // ── Sun visual ────────────────────────────────────────────────────────────
    const sunGeo = new THREE.SphereGeometry(12, 12, 8);
    const sunMat = new THREE.MeshBasicMaterial({
      color: 0xffffa0, depthWrite: false, depthTest: false,
    });
    this.sunMesh = new THREE.Mesh(sunGeo, sunMat);
    this.skyScene.add(this.sunMesh);

    // ── Moon visual ───────────────────────────────────────────────────────────
    const moonGeo = new THREE.SphereGeometry(8, 10, 7);
    const moonMat = new THREE.MeshBasicMaterial({
      color: 0xddeeff, depthWrite: false, depthTest: false,
    });
    this.moonMesh = new THREE.Mesh(moonGeo, moonMat);
    this.skyScene.add(this.moonMesh);

    // ── Stars ─────────────────────────────────────────────────────────────────
    this.stars = Renderer.buildStars();
    this.skyScene.add(this.stars);

    // ── Clouds ────────────────────────────────────────────────────────────────
    this.clouds = Renderer.buildClouds(this.skyScene);

    // ── World scene ───────────────────────────────────────────────────────────
    this.scene     = new THREE.Scene();
    this.scene.fog = new THREE.Fog(SKY_DAY.getHex(), 60, 130);

    // ── Chunk material ────────────────────────────────────────────────────────
    this.material = new THREE.ShaderMaterial({
      vertexShader:   VERT,
      fragmentShader: FRAG,
      uniforms: {
        uAtlas:         { value: atlas },
        uFogColor:      { value: new THREE.Color(SKY_DAY) },
        uFogNear:       { value: 60 },
        uFogFar:        { value: 130 },
        uDaylight:      { value: 1.0 },
        uBlocksPerRow:  { value: BLOCKS_PER_ROW  },
        uBlockRows:     { value: N_BLOCK_ROWS    },
        uNetCols:       { value: NET_COLS        },
        uNetRows:       { value: NET_ROWS        },
        uFacesPerBlock: { value: FACES_PER_BLOCK },
      },
      side:        THREE.FrontSide,
      transparent: true,
      depthWrite:  true,
    });

    // ── Scene lights (for mobs and shadow maps) ────────────────────────────────
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    this.sunLight     = new THREE.DirectionalLight(0xffffff, 0.8);
    this.sunLight.position.set(60, 200, 60);
    this.sunLight.castShadow           = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near   = 1;
    this.sunLight.shadow.camera.far    = 500;
    this.sunLight.shadow.camera.left   = -100;
    this.sunLight.shadow.camera.right  = 100;
    this.sunLight.shadow.camera.top    = 100;
    this.sunLight.shadow.camera.bottom = -100;
    this.sunLight.shadow.bias          = -0.0008;
    this.sunLight.shadow.normalBias    = 0.02;
    this.scene.add(this.ambientLight, this.sunLight, this.sunLight.target);

    // ── Block highlight (wireframe) ────────────────────────────────────────────
    const hlGeo = new THREE.BoxGeometry(1.002, 1.002, 1.002);
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true });
    this.highlight = new THREE.Mesh(hlGeo, hlMat);
    this.highlight.visible = false;
    this.scene.add(this.highlight);

    // ── Crack overlay ──────────────────────────────────────────────────────────
    this.crackTextures = Renderer.buildCrackTextures();
    const brGeo = new THREE.BoxGeometry(1.006, 1.006, 1.006);
    const brMat = new THREE.MeshBasicMaterial({
      map: this.crackTextures[0], transparent: true,
      depthWrite: false, polygonOffset: true,
      polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.breakOverlay = new THREE.Mesh(brGeo, brMat);
    this.breakOverlay.visible = false;
    this.scene.add(this.breakOverlay);
  }

  // ── Star generation ────────────────────────────────────────────────────────

  private static buildStars(): THREE.Points {
    const N   = 1800;
    const pos = new Float32Array(N * 3);
    const R   = 480;
    for (let i = 0; i < N; i++) {
      // Fibonacci sphere for even distribution
      const phi   = Math.acos(1 - 2 * (i + 0.5) / N);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      pos[i * 3]     = R * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = R * Math.cos(phi);  // some above and below horizon
      pos[i * 3 + 2] = R * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffffff, size: 1.6, sizeAttenuation: false,
      transparent: true, opacity: 0, depthWrite: false,
    });
    return new THREE.Points(geo, mat);
  }

  // ── Cloud generation ───────────────────────────────────────────────────────

  private static buildCloudTexture(): THREE.CanvasTexture {
    const S   = 256;
    const cvs = document.createElement('canvas');
    cvs.width = cvs.height = S;
    const ctx = cvs.getContext('2d')!;
    // Overlapping radial gradients produce soft puffy cloud shape
    const puffs: [number, number, number][] = [
      [128, 150, 92], [78,  145, 62], [182, 143, 66],
      [128, 106, 55], [90,  122, 46], [170, 120, 46],
      [50,  158, 38], [210, 155, 38],
    ];
    for (const [cx, cy, r] of puffs) {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0,    'rgba(255,255,255,0.90)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.50)');
      g.addColorStop(1,    'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
    }
    const tex = new THREE.CanvasTexture(cvs);
    return tex;
  }

  private static buildClouds(sky: THREE.Scene): CloudEntry[] {
    const cloudTex = Renderer.buildCloudTexture();
    const entries: CloudEntry[] = [];

    // 14 clouds distributed across the upper sky hemisphere
    const configs: [number, number, number, number, number][] = [
      // angle,  speed,      dist, y,   scaleW
      [0.0,      0.0028,     340,  72,  180],
      [0.55,     0.0022,     310,  95,  150],
      [1.20,     0.0035,     360,  80,  200],
      [1.80,     0.0018,     290,  110, 140],
      [2.40,     0.0030,     380,  65,  170],
      [2.95,     0.0025,     320,  88,  160],
      [3.60,     0.0032,     350,  100, 190],
      [4.10,     0.0020,     300,  75,  145],
      [4.70,     0.0027,     370,  90,  175],
      [5.30,     0.0038,     280,  120, 130],
      [0.90,     0.0015,     400,  55,  220],
      [2.10,     0.0033,     330,  85,  155],
      [3.30,     0.0022,     360,  105, 165],
      [4.90,     0.0029,     310,  70,  140],
    ];

    for (const [angle, speed, dist, y, scaleW] of configs) {
      const mat = new THREE.SpriteMaterial({
        map: cloudTex, transparent: true, opacity: 0.75,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(scaleW, scaleW * 0.36, 1);
      sprite.position.set(
        Math.cos(angle) * dist, y, Math.sin(angle) * dist,
      );
      sky.add(sprite);
      entries.push({ sprite, angle, speed, dist, y });
    }
    return entries;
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
      const hlMat = this.highlight.material as THREE.MeshBasicMaterial;
      hlMat.color.setRGB(1, Math.max(0, 1 - progress * 1.5), 0);

      const show = progress > 0.01;
      this.breakOverlay.visible = show;
      if (show) {
        this.breakOverlay.position.copy(this.highlight.position);
        const stage = Math.min(9, Math.floor(progress * 10));
        if (stage !== this.crackStage) {
          this.crackStage = stage;
          const brMat = this.breakOverlay.material as THREE.MeshBasicMaterial;
          brMat.map = this.crackTextures[stage];
          brMat.needsUpdate = true;
        }
      } else {
        this.crackStage = -1;
      }
    } else {
      this.highlight.visible    = false;
      this.breakOverlay.visible = false;
      this.crackStage = -1;
    }
  }

  removeChunk(chunk: Chunk): void {
    if (chunk.mesh) {
      this.scene.remove(chunk.mesh);
      chunk.mesh.geometry.dispose();
      chunk.mesh = null;
    }
  }

  /**
   * Update sky, lighting, sun/moon/stars/clouds each frame.
   *
   * @param daylight  [0,1] — 1 = noon, 0 = midnight
   * @param time      [0,1] — cycle position (0 = noon, 0.5 = midnight)
   * @param cameraPos camera world position (shadow camera follows this)
   * @param dt        frame delta time in seconds (for cloud animation)
   */
  updateSky(daylight: number, time: number, cameraPos: THREE.Vector3, dt: number): void {
    // ── Sky / fog colour ──────────────────────────────────────────────────────
    let sky: THREE.Color;
    if (daylight > 0.4) {
      sky = SKY_DUSK.clone().lerp(SKY_DAY, (daylight - 0.4) / 0.6);
    } else {
      sky = SKY_NIGHT.clone().lerp(SKY_DUSK, daylight / 0.4);
    }
    this.gl.setClearColor(sky);
    (this.scene.fog as THREE.Fog).color.copy(sky);
    this.material.uniforms.uFogColor.value.copy(sky);
    this.material.uniforms.uDaylight.value = daylight;

    // ── Sun position (for visuals only) ──────────────────────────────────────
    const angle  = time * Math.PI * 2;
    const sdx = Math.sin(angle) * 0.4;
    const sdy = Math.cos(angle);          // +1 at noon, −1 at midnight
    const sdz = Math.sin(angle) * 0.9;

    // ── Scene lights ──────────────────────────────────────────────────────────
    this.ambientLight.intensity = 0.08 + daylight * 0.45;
    this.sunLight.intensity     = daylight * 0.85;

    // Shadow camera follows player, oriented toward sun.
    const len = Math.sqrt(sdx * sdx + sdy * sdy + sdz * sdz);
    const SD = 180;
    this.sunLight.position.set(
      cameraPos.x + (sdx / len) * SD,
      cameraPos.y + (sdy / len) * SD,
      cameraPos.z + (sdz / len) * SD,
    );
    this.sunLight.target.position.copy(cameraPos);
    this.sunLight.target.updateMatrixWorld();

    // ── Sun & Moon in sky scene (always visible, no fog) ─────────────────────
    const ORBIT = 400;
    const ox = Math.sin(angle) * ORBIT;
    const oy = Math.cos(angle) * ORBIT;
    this.sunMesh.position.set(ox * 0.4, oy, ox * 0.9);
    this.moonMesh.position.set(-ox * 0.4, -oy, -ox * 0.9);

    // Sun/moon colour and visibility
    const sunMat  = this.sunMesh.material  as THREE.MeshBasicMaterial;
    const moonMat = this.moonMesh.material as THREE.MeshBasicMaterial;
    // Sun: warm white at noon, orange-red near horizon
    const sunHorizon = Math.max(0, 1 - Math.abs(sdy) * 2.5);
    sunMat.color.setRGB(1, 0.9 + sunHorizon * 0.1 - sunHorizon * 0.35, 0.6 - sunHorizon * 0.5);
    this.sunMesh.visible  = sdy > -0.12;
    this.moonMesh.visible = sdy < 0.12;

    // ── Stars: fade in as daylight drops ─────────────────────────────────────
    const starMat = this.stars.material as THREE.PointsMaterial;
    starMat.opacity = Math.max(0, Math.min(1, (0.3 - daylight) / 0.3));

    // ── Clouds: drift + colour tint ───────────────────────────────────────────
    // Tint: white during day, warm orange near dusk, dark grey at night
    let cloudR: number, cloudG: number, cloudB: number;
    if (daylight > 0.5) {
      cloudR = 1; cloudG = 1; cloudB = 1;
    } else if (daylight > 0.2) {
      const t = (daylight - 0.2) / 0.3;
      cloudR = 1; cloudG = 0.6 + t * 0.4; cloudB = 0.35 + t * 0.65;
    } else {
      const t = daylight / 0.2;
      cloudR = 0.28 + t * 0.72; cloudG = 0.22 + t * 0.38; cloudB = 0.28 + t * 0.07;
    }
    const cloudOpacity = 0.55 + daylight * 0.25;

    for (const c of this.clouds) {
      c.angle += c.speed * dt;
      c.sprite.position.set(
        Math.cos(c.angle) * c.dist, c.y, Math.sin(c.angle) * c.dist,
      );
      const m = c.sprite.material as THREE.SpriteMaterial;
      m.color.setRGB(cloudR, cloudG, cloudB);
      m.opacity = cloudOpacity;
    }

    moonMat.color.setRGB(0.84 + daylight * 0.16, 0.9 + daylight * 0.1, 1);
  }

  render(camera: THREE.PerspectiveCamera): void {
    // ── Sync sky camera (rotation only — sky is at "infinite" distance) ───────
    this.skyCamera.quaternion.copy(camera.quaternion);
    this.skyCamera.fov    = camera.fov;
    this.skyCamera.aspect = camera.aspect;
    this.skyCamera.updateProjectionMatrix();

    // ── Pass 1: sky (written first, depth not needed) ─────────────────────────
    this.gl.clear(true, true, false);
    this.gl.render(this.skyScene, this.skyCamera);

    // ── Rebuild dirty chunk meshes ────────────────────────────────────────────
    this.projMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projMat);

    let rebuilt = 0;
    this.world.forEachChunk(chunk => {
      if (rebuilt >= MAX_DIRTY_PER_FRAME) return;
      if (chunk.isDirty && this.frustum.intersectsBox(chunk.boundingBox)) {
        this.rebuildMesh(chunk); rebuilt++;
      }
    });
    if (rebuilt < 2) {
      this.world.forEachChunk(chunk => {
        if (rebuilt >= 2) return;
        if (chunk.isDirty) { this.rebuildMesh(chunk); rebuilt++; }
      });
    }

    // ── Pass 2: world — clear depth so world always renders in front of sky ───
    this.gl.clearDepth();
    this.gl.render(this.scene, camera);
  }

  // ── Crack texture generation ───────────────────────────────────────────────

  private static buildCrackTextures(): THREE.CanvasTexture[] {
    const SIZE = 32;
    const ARM_ANGLES = [0.26, 1.18, 1.96, 2.75, 3.67, 4.55, 5.24, 6.02];

    return Array.from({ length: 10 }, (_, stage) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = SIZE;
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, SIZE, SIZE);

      ctx.fillStyle = `rgba(0,0,0,${0.04 + stage * 0.042})`;
      ctx.fillRect(0, 0, SIZE, SIZE);

      const cx = SIZE / 2, cy = SIZE / 2;
      const numArms = Math.min(2 + stage, 8);
      ctx.strokeStyle = 'rgba(8,4,0,0.90)';
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';

      for (let arm = 0; arm < numArms; arm++) {
        const baseAngle = ARM_ANGLES[arm];
        const armLen  = (3.2 + stage * 0.88) * (SIZE / 16);
        const numSegs = 3 + Math.floor(stage / 2);
        ctx.lineWidth = 0.9 - arm * 0.04;
        Renderer.drawCrackArm(ctx, cx, cy, baseAngle, armLen, numSegs, arm * 31);

        if (stage >= 3 && arm < stage) {
          const brPt  = armLen * 0.48;
          const brX   = cx + Math.cos(baseAngle) * brPt;
          const brY   = cy + Math.sin(baseAngle) * brPt;
          ctx.lineWidth = 0.65;
          Renderer.drawCrackArm(ctx, brX, brY, baseAngle + (arm % 2 === 0 ? 0.88 : -0.88), armLen * 0.48, numSegs - 1, arm * 17 + 5);
        }
        if (stage >= 6 && arm < stage - 3) {
          const brPt2 = armLen * 0.78;
          const brX2  = cx + Math.cos(baseAngle) * brPt2;
          const brY2  = cy + Math.sin(baseAngle) * brPt2;
          ctx.lineWidth = 0.5;
          Renderer.drawCrackArm(ctx, brX2, brY2, baseAngle + (arm % 2 === 0 ? -0.65 : 0.65), armLen * 0.32, numSegs - 2, arm * 13 + 3);
        }
      }

      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 1.8 + stage * 0.18);
      grad.addColorStop(0, `rgba(0,0,0,${0.55 + stage * 0.04})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, SIZE, SIZE);

      const tex = new THREE.CanvasTexture(canvas);
      tex.magFilter = tex.minFilter = THREE.LinearFilter;
      return tex;
    });
  }

  private static drawCrackArm(
    ctx: CanvasRenderingContext2D,
    x: number, y: number, angle: number, len: number, numSegs: number, seed: number,
  ): void {
    ctx.beginPath(); ctx.moveTo(x, y);
    let px = x, py = y;
    const dl = len / numSegs;
    for (let s = 1; s <= numSegs; s++) {
      const a = angle + Math.sin(seed + s * 43) * 0.40;
      px = Math.max(0.5, Math.min(31.5, px + Math.cos(a) * dl));
      py = Math.max(0.5, Math.min(31.5, py + Math.sin(a) * dl));
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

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
    geo.setAttribute('position',  new THREE.BufferAttribute(data.positions,   3));
    geo.setAttribute('normal',    new THREE.BufferAttribute(data.normals,     3));
    geo.setAttribute('color',     new THREE.BufferAttribute(data.colors,      3));
    geo.setAttribute('tileUV',    new THREE.BufferAttribute(data.tileUVs,     2));
    geo.setAttribute('tileIndex', new THREE.BufferAttribute(data.tileIndices, 1));
    geo.setIndex(new THREE.BufferAttribute(data.indices, 1));

    const mesh = new THREE.Mesh(geo, this.material);
    mesh.position.set(cx * CHUNK_WIDTH, 0, cz * CHUNK_DEPTH);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.castShadow    = true;

    chunk.mesh = mesh;
    this.scene.add(mesh);
  }
}
