import * as THREE from 'three';

const ARM_ANGLES = [0.26, 1.18, 1.96, 2.75, 3.67, 4.55, 5.24, 6.02];
const CRACK_SIZE = 32;

export interface BlockHighlightState {
  wireframe: THREE.Mesh;
  breakOverlay: THREE.Mesh;
  crackTextures: THREE.CanvasTexture[];
  crackStage: number;
}

export function createBlockHighlight(scene: THREE.Scene): BlockHighlightState {
  const wireframe = createWireframe();
  const crackTextures = buildCrackTextures();
  const breakOverlay = createBreakOverlay(crackTextures[0]);

  wireframe.visible = false;
  breakOverlay.visible = false;
  scene.add(wireframe);
  scene.add(breakOverlay);

  return { wireframe, breakOverlay, crackTextures, crackStage: -1 };
}

function createWireframe(): THREE.Mesh {
  const geo = new THREE.BoxGeometry(1.002, 1.002, 1.002);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true });
  return new THREE.Mesh(geo, mat);
}

function createBreakOverlay(texture: THREE.CanvasTexture): THREE.Mesh {
  const geo = new THREE.BoxGeometry(1.006, 1.006, 1.006);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  return new THREE.Mesh(geo, mat);
}

export interface HighlightTarget {
  x: number;
  y: number;
  z: number;
}

export function updateHighlight(
  state: BlockHighlightState,
  target: HighlightTarget | null,
  progress: number,
): void {
  if (!target) {
    hideHighlight(state);
    return;
  }
  showHighlight(state, target, progress);
}

function showHighlight(
  state: BlockHighlightState,
  target: HighlightTarget,
  progress: number,
): void {
  state.wireframe.visible = true;
  state.wireframe.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);

  const mat = state.wireframe.material as THREE.MeshBasicMaterial;
  mat.color.setRGB(1, Math.max(0, 1 - progress * 1.5), 0);

  const showCrack = progress > 0.01;
  state.breakOverlay.visible = showCrack;

  if (showCrack) {
    state.breakOverlay.position.copy(state.wireframe.position);
    const stage = Math.min(9, Math.floor(progress * 10));
    if (stage !== state.crackStage) {
      state.crackStage = stage;
      const brMat = state.breakOverlay.material as THREE.MeshBasicMaterial;
      brMat.map = state.crackTextures[stage];
      brMat.needsUpdate = true;
    }
  } else {
    state.crackStage = -1;
  }
}

function hideHighlight(state: BlockHighlightState): void {
  state.wireframe.visible = false;
  state.breakOverlay.visible = false;
  state.crackStage = -1;
}

function buildCrackTextures(): THREE.CanvasTexture[] {
  return Array.from({ length: 10 }, (_, stage) => buildCrackStage(stage));
}

function buildCrackStage(stage: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CRACK_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);
  ctx.clearRect(0, 0, CRACK_SIZE, CRACK_SIZE);

  ctx.fillStyle = `rgba(0,0,0,${0.04 + stage * 0.042})`;
  ctx.fillRect(0, 0, CRACK_SIZE, CRACK_SIZE);

  drawCrackArms(ctx, stage);
  drawCenterGlow(ctx, stage);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  return tex;
}

function drawCrackArms(ctx: CanvasRenderingContext2D, stage: number): void {
  const cx = CRACK_SIZE / 2;
  const cy = CRACK_SIZE / 2;
  const numArms = Math.min(2 + stage, 8);
  ctx.strokeStyle = 'rgba(8,4,0,0.90)';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let arm = 0; arm < numArms; arm++) {
    const baseAngle = ARM_ANGLES[arm];
    const armLen = (3.2 + stage * 0.88) * (CRACK_SIZE / 16);
    const numSegs = 3 + Math.floor(stage / 2);
    ctx.lineWidth = 0.9 - arm * 0.04;
    drawCrackArm(ctx, cx, cy, baseAngle, armLen, numSegs, arm * 31);

    drawBranch(ctx, cx, cy, baseAngle, armLen, numSegs, stage, arm);
  }
}

function drawBranch(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  baseAngle: number,
  armLen: number,
  numSegs: number,
  stage: number,
  arm: number,
): void {
  if (stage >= 3 && arm < stage) {
    const brPt = armLen * 0.48;
    const brX = cx + Math.cos(baseAngle) * brPt;
    const brY = cy + Math.sin(baseAngle) * brPt;
    ctx.lineWidth = 0.65;
    const off = arm % 2 === 0 ? 0.88 : -0.88;
    drawCrackArm(ctx, brX, brY, baseAngle + off, armLen * 0.48, numSegs - 1, arm * 17 + 5);
  }
  if (stage >= 6 && arm < stage - 3) {
    const brPt2 = armLen * 0.78;
    const brX2 = cx + Math.cos(baseAngle) * brPt2;
    const brY2 = cy + Math.sin(baseAngle) * brPt2;
    ctx.lineWidth = 0.5;
    const off2 = arm % 2 === 0 ? -0.65 : 0.65;
    drawCrackArm(ctx, brX2, brY2, baseAngle + off2, armLen * 0.32, numSegs - 2, arm * 13 + 3);
  }
}

function drawCenterGlow(ctx: CanvasRenderingContext2D, stage: number): void {
  const cx = CRACK_SIZE / 2;
  const cy = CRACK_SIZE / 2;
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 1.8 + stage * 0.18);
  grad.addColorStop(0, `rgba(0,0,0,${0.55 + stage * 0.04})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CRACK_SIZE, CRACK_SIZE);
}

function drawCrackArm(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  len: number,
  numSegs: number,
  seed: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x, y);
  let px = x;
  let py = y;
  const dl = len / numSegs;
  for (let s = 1; s <= numSegs; s++) {
    const a = angle + Math.sin(seed + s * 43) * 0.4;
    px = Math.max(0.5, Math.min(31.5, px + Math.cos(a) * dl));
    py = Math.max(0.5, Math.min(31.5, py + Math.sin(a) * dl));
    ctx.lineTo(px, py);
  }
  ctx.stroke();
}
