/**
 * @file camera.ts
 * @description Perspective camera creation, resize handling, and transform sync from player position
 * @author Tomi-Tom
 */

import * as THREE from 'three';

export function createCamera(fov = 75, near = 0.05, far = 500): THREE.PerspectiveCamera {
  const aspect = window.innerWidth / window.innerHeight;
  const camera = new THREE.PerspectiveCamera(fov, aspect, near, far);
  camera.rotation.order = 'YXZ';
  return camera;
}

export function handleCameraResize(camera: THREE.PerspectiveCamera): () => void {
  const onResize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', onResize);
  return () => window.removeEventListener('resize', onResize);
}

export function syncCameraTransform(
  camera: THREE.PerspectiveCamera,
  x: number,
  y: number,
  z: number,
  yaw: number,
  pitch: number,
): void {
  camera.position.set(x, y, z);
  camera.rotation.y = yaw;
  camera.rotation.x = pitch;
}
