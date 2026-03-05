import * as THREE from 'three';

/**
 * Thin wrapper around THREE.PerspectiveCamera for a first-person view.
 * Rotation uses order 'YXZ': yaw applied first, then pitch — the standard
 * FPS convention that avoids gimbal lock for typical head angles.
 */
export class Camera {
  readonly camera: THREE.PerspectiveCamera;

  constructor(fov = 75, near = 0.05, far = 500) {
    this.camera = new THREE.PerspectiveCamera(
      fov,
      window.innerWidth / window.innerHeight,
      near,
      far,
    );
    this.camera.rotation.order = 'YXZ';

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
    });
  }

  /** Update position and Euler angles from Controls every frame. */
  setTransform(position: THREE.Vector3, yaw: number, pitch: number): void {
    this.camera.position.copy(position);
    this.camera.rotation.y = yaw;
    this.camera.rotation.x = pitch;
  }

  setFov(fov: number): void {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  get position(): THREE.Vector3 {
    return this.camera.position;
  }
}
