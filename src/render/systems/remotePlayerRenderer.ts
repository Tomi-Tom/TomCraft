/**
 * Renders remote player entities with player model + floating nametag.
 *
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { playerTags } from '../../gameplay/components/playerTag';
import { buildPlayerModel, animatePlayerModel } from './playerModelBuilder';

interface RemotePlayerMesh {
  group: THREE.Group;
  model: THREE.Group;
  nametag: THREE.Sprite;
}

const remoteMeshes = new Map<number, RemotePlayerMesh>();
let scene: THREE.Scene | null = null;

export function initRemotePlayerRenderer(s: THREE.Scene): void {
  scene = s;
}

function createNametag(name: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.Sprite(new THREE.SpriteMaterial());

  // Background
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.font = 'bold 28px monospace';
  const measured = ctx.measureText(name).width;
  const pad = 12;
  ctx.fillRect((256 - measured - pad * 2) / 2, 8, measured + pad * 2, 44);

  // Text
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 128, 32);

  const texture = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: texture, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2, 0.5, 1);
  return sprite;
}

function ensureMesh(entity: number): RemotePlayerMesh | null {
  const existing = remoteMeshes.get(entity);
  if (existing) return existing;
  if (!scene) return null;

  const pt = playerTags.get(entity);
  if (!pt || !pt.isRemote) return null;

  const group = new THREE.Group();
  const model = buildPlayerModel();
  group.add(model);

  const nametag = createNametag(pt.displayName ?? 'Player');
  nametag.position.set(0, 2.3, 0);
  group.add(nametag);

  scene.add(group);
  const mesh: RemotePlayerMesh = { group, model, nametag };
  remoteMeshes.set(entity, mesh);
  return mesh;
}

export function updateRemotePlayerRenderer(dt: number): void {
  const players = queryEntities([transforms, playerTags]);

  // Remove meshes for despawned entities
  for (const [entity, mesh] of remoteMeshes) {
    if (!playerTags.has(entity) || !playerTags.get(entity)?.isRemote) {
      scene?.remove(mesh.group);
      remoteMeshes.delete(entity);
    }
  }

  // Update existing remote players
  for (const entity of players) {
    const pt = playerTags.get(entity);
    if (!pt?.isRemote) continue;

    const mesh = ensureMesh(entity);
    if (!mesh) continue;

    const tf = transforms.get(entity);
    if (!tf) continue;

    mesh.group.position.set(tf.x, tf.y, tf.z);
    mesh.model.rotation.y = tf.ry;

    const vel = velocities.get(entity);
    const spd = vel ? Math.sqrt(vel.dx * vel.dx + vel.dz * vel.dz) : 0;
    animatePlayerModel(mesh.model, spd, dt);
  }
}

export function disposeRemotePlayerRenderer(): void {
  for (const [, mesh] of remoteMeshes) {
    scene?.remove(mesh.group);
  }
  remoteMeshes.clear();
  scene = null;
}
