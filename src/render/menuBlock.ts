import * as THREE from 'three';
import { hashSeed, createBlockContent, disposeBlockContent } from './blockShapeGen';

interface ParticleOrbit {
  radius: number;
  speed: number;
  phase: number;
  yOffset: number;
}
interface SeedTween {
  phase: 'shrink' | 'grow' | 'none';
  elapsed: number;
  pendingHash: number;
}
export interface MenuBlockState {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  blockGroup: THREE.Group;
  blockMaterial: THREE.MeshStandardMaterial;
  particles: THREE.Points;
  particleOrbits: ParticleOrbit[];
  orbitLight: THREE.PointLight;
  time: number;
  mouseX: number;
  mouseY: number;
  currentCameraX: number;
  currentCameraY: number;
  frameId: number;
  lastTime: number;
  active: boolean;
  seedTween: SeedTween;
  cleanups: (() => void)[];
}

function createLighting(scene: THREE.Scene): THREE.PointLight {
  const d = new THREE.DirectionalLight(0xfff0dd, 1.2);
  d.position.set(3, 4, 2);
  scene.add(d, new THREE.AmbientLight(0x604830, 0.4));
  const o = new THREE.PointLight(0xdc9a40, 0.6);
  scene.add(o);
  return o;
}
function createBlockMesh(scene: THREE.Scene): {
  blockGroup: THREE.Group;
  blockMaterial: THREE.MeshStandardMaterial;
} {
  const blockMaterial = new THREE.MeshStandardMaterial({
    color: 0xc9a84c,
    metalness: 0.3,
    roughness: 0.6,
    emissive: 0xb88e4a,
    emissiveIntensity: 0.05,
  });
  const blockGroup = new THREE.Group();
  blockGroup.add(createBlockContent(0, blockMaterial));
  scene.add(blockGroup);
  return { blockGroup, blockMaterial };
}
function createParticles(scene: THREE.Scene): { pts: THREE.Points; orbits: ParticleOrbit[] } {
  const n = 30,
    pos = new Float32Array(n * 3),
    orbits: ParticleOrbit[] = [];
  for (let i = 0; i < n; i++) {
    orbits.push({
      radius: 1.5 + Math.random() * 1.5,
      speed: 0.2 + Math.random() * 0.6,
      phase: Math.random() * Math.PI * 2,
      yOffset: -1 + Math.random() * 2,
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xe8d5a3,
    size: 0.08,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  return { pts, orbits };
}
function bindEvents(
  s: MenuBlockState,
  gl: THREE.WebGLRenderer,
  cam: THREE.PerspectiveCamera,
): void {
  const onResize = (): void => {
    gl.setSize(innerWidth, innerHeight);
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
  };
  const onMouse = (e: MouseEvent): void => {
    s.mouseX = e.clientX / innerWidth;
    s.mouseY = e.clientY / innerHeight;
  };
  addEventListener('resize', onResize);
  document.addEventListener('mousemove', onMouse);
  s.cleanups.push(
    () => removeEventListener('resize', onResize),
    () => document.removeEventListener('mousemove', onMouse),
  );
}
function initRenderer(canvas: HTMLCanvasElement): {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
} {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true });
  gl.setSize(innerWidth, innerHeight);
  gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  gl.setClearColor(0x0d0b0f);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 100);
  camera.position.set(0, 0.5, 5.5);
  camera.lookAt(0, 0, 0);
  return { gl, scene, camera };
}
export function createMenuBlock(canvas: HTMLCanvasElement): MenuBlockState {
  const { gl, scene, camera } = initRenderer(canvas);
  const orbitLight = createLighting(scene);
  const { blockGroup, blockMaterial } = createBlockMesh(scene);
  const { pts, orbits } = createParticles(scene);
  const s: MenuBlockState = {
    gl,
    scene,
    camera,
    blockGroup,
    blockMaterial,
    particles: pts,
    particleOrbits: orbits,
    orbitLight,
    time: 0,
    mouseX: 0.5,
    mouseY: 0.5,
    currentCameraX: 0,
    currentCameraY: 0.5,
    frameId: 0,
    lastTime: 0,
    active: false,
    seedTween: { phase: 'none', elapsed: 0, pendingHash: 0 },
    cleanups: [],
  };
  bindEvents(s, gl, camera);
  return s;
}
export function startMenuBlock(s: MenuBlockState): void {
  if (s.active) return;
  s.active = true;
  s.lastTime = performance.now();
  const loop = (ts: number): void => {
    if (!s.active) return;
    const dt = Math.min((ts - s.lastTime) / 1000, 0.1);
    s.lastTime = ts;
    updateMenuBlock(s, dt);
    s.gl.render(s.scene, s.camera);
    s.frameId = requestAnimationFrame(loop);
  };
  s.frameId = requestAnimationFrame(loop);
}
export function stopMenuBlock(s: MenuBlockState): void {
  s.active = false;
  if (s.frameId) {
    cancelAnimationFrame(s.frameId);
    s.frameId = 0;
  }
}
export function disposeMenuBlock(s: MenuBlockState): void {
  stopMenuBlock(s);
  s.cleanups.forEach((fn) => fn());
  s.blockGroup.children.forEach((c) => disposeBlockContent(c));
  s.blockMaterial.dispose();
  s.particles.geometry.dispose();
  (s.particles.material as THREE.PointsMaterial).dispose();
  s.gl.dispose();
}
export function updateBlockSeed(s: MenuBlockState, seed: string): void {
  s.seedTween = { phase: 'shrink', elapsed: 0, pendingHash: hashSeed(seed) };
}
function updateSeedTween(s: MenuBlockState, dt: number): void {
  const tw = s.seedTween;
  if (tw.phase === 'shrink') {
    tw.elapsed += dt * 1000;
    const t = Math.min(tw.elapsed / 200, 1);
    s.blockGroup.scale.setScalar(1 - 0.2 * t);
    if (t >= 1) {
      for (const c of [...s.blockGroup.children]) {
        disposeBlockContent(c);
        s.blockGroup.remove(c);
      }
      s.blockGroup.add(createBlockContent(tw.pendingHash, s.blockMaterial));
      tw.phase = 'grow';
      tw.elapsed = 0;
    }
  } else if (tw.phase === 'grow') {
    tw.elapsed += dt * 1000;
    const t = Math.min(tw.elapsed / 300, 1);
    s.blockGroup.scale.setScalar(0.8 + 0.2 * t);
    if (t >= 1) {
      s.blockGroup.scale.setScalar(1);
      tw.phase = 'none';
    }
  }
}
function updateParticles(s: MenuBlockState): void {
  const p = s.particles.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < s.particleOrbits.length; i++) {
    const o = s.particleOrbits[i];
    p.setXYZ(
      i,
      o.radius * Math.cos(s.time * o.speed + o.phase),
      o.yOffset + Math.sin(s.time * o.speed * 0.7 + o.phase) * 0.3,
      o.radius * Math.sin(s.time * o.speed + o.phase),
    );
  }
  p.needsUpdate = true;
}
function updateMenuBlock(s: MenuBlockState, dt: number): void {
  s.time += dt;
  s.blockGroup.rotation.y += 0.3 * dt;
  s.blockGroup.rotation.x += 0.1 * dt;
  updateSeedTween(s, dt);
  s.orbitLight.position.set(Math.cos(s.time * 0.5) * 3, 1.5, Math.sin(s.time * 0.5) * 3);
  updateParticles(s);
  s.currentCameraX += ((s.mouseX - 0.5) * 0.5 - s.currentCameraX) * Math.min(dt * 4, 1);
  s.currentCameraY += (0.5 + (s.mouseY - 0.5) * 0.3 - s.currentCameraY) * Math.min(dt * 4, 1);
  s.camera.position.set(s.currentCameraX, s.currentCameraY, 5.5);
  s.camera.lookAt(0, 0, 0);
}
