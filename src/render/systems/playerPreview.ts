/**
 * @file playerPreview.ts
 * @description Singleton canvas renderer showing the slowly turning player model in the inventory screen
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import { buildPlayerModel, animatePlayerModel } from './playerModelBuilder';

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let model: THREE.Group | null = null;
let angle = 0;

function init(canvas: HTMLCanvasElement): void {
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setSize(canvas.clientWidth, canvas.clientHeight);
  renderer.setClearColor(0x000000, 0);
  scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const dir = new THREE.DirectionalLight(0xffffff, 0.8);
  dir.position.set(2, 3, -2);
  scene.add(dir);
  camera = new THREE.PerspectiveCamera(30, canvas.clientWidth / canvas.clientHeight, 0.1, 10);
  camera.position.set(0, 1.0, 3.5);
  camera.lookAt(0, 0.75, 0);
  model = buildPlayerModel();
  if (scene) scene.add(model);
}

export function ensurePlayerPreview(): void {
  if (renderer) return;
  const canvas = document.getElementById('inv-player-canvas') as HTMLCanvasElement | null;
  if (canvas) init(canvas);
}

export function updatePlayerPreview(dt: number): void {
  if (!renderer || !scene || !camera || !model) return;
  angle += dt * 0.5;
  model.rotation.y = Math.sin(angle) * 0.5;
  animatePlayerModel(model, 0, dt);
  renderer.render(scene, camera);
}

export function disposePlayerPreview(): void {
  if (renderer) {
    renderer.dispose();
    renderer = null;
  }
  model = null;
  scene = null;
  camera = null;
}
