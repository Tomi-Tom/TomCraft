import * as THREE from 'three';
import { BlockType, BLOCK_SOLID, BLOCK_CROSS } from './chunk';
import type { World } from './world';

// ─── Constants ────────────────────────────────────────────────────────────────

const GRAVITY       = 18.0;
const PICKUP_DELAY  = 0.5;   // seconds before item can be picked up
const ATTRACT_DIST  = 2.5;   // blocks — start flying toward player
const PICKUP_DIST   = 0.7;   // blocks — actually collected
const ATTRACT_SPEED = 8.0;
const DESPAWN_TIME  = 300.0; // 5 minutes
const BOB_SPEED     = Math.PI;
const BOB_HEIGHT    = 0.08;
const ROTATE_SPEED  = 1.8;
const ITEM_SIZE     = 0.25;

// Shared geometries (never disposed)
const GEO_BOX    = new THREE.BoxGeometry(ITEM_SIZE, ITEM_SIZE, ITEM_SIZE);
const GEO_SPRITE = new THREE.PlaneGeometry(ITEM_SIZE * 1.3, ITEM_SIZE * 1.3);

// ─── Texture mapping ──────────────────────────────────────────────────────────
// Maps each BlockType to the PNG filename to use as the item drop texture.

const ITEM_PNG: Partial<Record<BlockType, string>> = {
  [BlockType.GRASS]:          'grass_side',
  [BlockType.DIRT]:           'dirt',
  [BlockType.STONE]:          'stone',
  [BlockType.SAND]:           'sand',
  [BlockType.WATER]:          'water',
  [BlockType.WOOD]:           'wood_side',
  [BlockType.LEAVES]:         'leaves',
  [BlockType.BEDROCK]:        'bedrock',
  [BlockType.COBBLESTONE]:    'cobblestone',
  [BlockType.GRAVEL]:         'gravel',
  [BlockType.COAL_ORE]:       'coal_ore',
  [BlockType.IRON_ORE]:       'iron_ore',
  [BlockType.SNOW_GRASS]:     'snow_side',
  [BlockType.BIRCH_WOOD]:     'birch_side',
  [BlockType.BIRCH_LEAVES]:   'birch_leaves',
  [BlockType.SPRUCE_WOOD]:    'spruce_side',
  [BlockType.SPRUCE_LEAVES]:  'spruce_leaves',
  [BlockType.PODZOL]:         'podzol_side',
  [BlockType.CACTUS]:         'cactus_side',
  [BlockType.RED_SAND]:       'red_sand',
  [BlockType.TALL_GRASS]:     'tall_grass',
  [BlockType.ROSE]:           'rose',
  [BlockType.DANDELION]:      'dandelion',
  [BlockType.FERN]:           'fern',
  [BlockType.POPPY]:          'poppy',
  [BlockType.OAK_PLANKS]:     'oak_planks',
  [BlockType.GLASS]:          'glass',
  [BlockType.SANDSTONE]:      'sandstone',
  [BlockType.STONE_BRICKS]:   'stone_bricks',
  [BlockType.CRAFTING_TABLE]: 'crafting_table_side',
};

const loader   = new THREE.TextureLoader();
const texCache = new Map<BlockType, THREE.Texture>();

function getTexture(type: BlockType): THREE.Texture | null {
  if (texCache.has(type)) return texCache.get(type)!;
  const name = ITEM_PNG[type];
  if (!name) return null;
  const tex = loader.load(`/assets/textures/blocks/${name}.png`);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(type, tex);
  return tex;
}

// ─── ItemEntityManager ────────────────────────────────────────────────────────

interface Item {
  mesh:     THREE.Mesh;
  vel:      THREE.Vector3;
  type:     BlockType;
  age:      number;
  landed:   boolean;
  landY:    number;
  bobPhase: number;
}

export class ItemEntityManager {
  private items: Item[] = [];

  constructor(private readonly scene: THREE.Scene) {}

  // ── Public API ──────────────────────────────────────────────────────────────

  spawn(wx: number, wy: number, wz: number, type: BlockType): void {
    const tex      = getTexture(type);
    const isSprite = BLOCK_CROSS[type] === 1;
    const geo      = isSprite ? GEO_SPRITE : GEO_BOX;
    const mat      = tex
      ? new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.1, side: THREE.DoubleSide })
      : new THREE.MeshBasicMaterial({ color: 0x888888 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(wx + 0.5, wy + 0.5, wz + 0.5);
    mesh.rotation.x = Math.PI / 6;

    // Random horizontal kick
    const angle = Math.random() * Math.PI * 2;
    const speed = 2.0 + Math.random() * 2.0;
    const vel   = new THREE.Vector3(
      Math.cos(angle) * speed,
      4.0 + Math.random() * 2.0,
      Math.sin(angle) * speed,
    );

    this.scene.add(mesh);
    this.items.push({
      mesh,
      vel,
      type,
      age:      0,
      landed:   false,
      landY:    0,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  /**
   * Advance physics, bobbing, rotation, and pickup detection.
   * `onPickup` returns true if the item was successfully added to inventory
   * (false = inventory full, item stays).
   */
  update(
    dt:        number,
    playerPos: THREE.Vector3,
    world:     World,
    onPickup:  (type: BlockType) => boolean,
  ): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.age += dt;

      if (item.age > DESPAWN_TIME) { this.removeItem(i); continue; }

      const pos = item.mesh.position;

      // ── Physics / bobbing ────────────────────────────────────────────────
      if (!item.landed) {
        item.vel.y -= GRAVITY * dt;

        const nx = pos.x + item.vel.x * dt;
        const ny = pos.y + item.vel.y * dt;
        const nz = pos.z + item.vel.z * dt;

        // Simple ground check: block below item centre
        const bx = Math.floor(nx);
        const by = Math.floor(ny - ITEM_SIZE / 2);
        const bz = Math.floor(nz);

        if (item.vel.y < 0 && BLOCK_SOLID[world.getBlock(bx, by, bz)]) {
          item.landed   = true;
          item.landY    = (by + 1) + ITEM_SIZE / 2;
          item.vel.set(0, 0, 0);
          pos.set(nx, item.landY, nz);
        } else {
          pos.set(nx, ny, nz);
        }
      } else {
        // Bob up and down
        item.bobPhase += BOB_SPEED * dt;
        pos.y = item.landY + Math.sin(item.bobPhase) * BOB_HEIGHT;
      }

      // Rotate on Y axis
      item.mesh.rotation.y += ROTATE_SPEED * dt;

      // ── Pickup detection ────────────────────────────────────────────────
      if (item.age < PICKUP_DELAY) continue;

      const dx = playerPos.x - pos.x;
      const dy = playerPos.y + 0.9 - pos.y; // aim toward player torso
      const dz = playerPos.z - pos.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (distSq < PICKUP_DIST * PICKUP_DIST) {
        if (onPickup(item.type)) { this.removeItem(i); }
        continue;
      }

      if (distSq < ATTRACT_DIST * ATTRACT_DIST) {
        const dist  = Math.sqrt(distSq);
        const spd   = ATTRACT_SPEED * (1.0 - dist / ATTRACT_DIST) + 5.0;
        pos.x      += (dx / dist) * spd * dt;
        pos.y      += (dy / dist) * spd * dt;
        pos.z      += (dz / dist) * spd * dt;
        item.landed = false; // lift off ground while attracted
      }
    }
  }

  clear(): void {
    for (const item of this.items) {
      this.scene.remove(item.mesh);
      (item.mesh.material as THREE.Material).dispose();
    }
    this.items = [];
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  private removeItem(i: number): void {
    const item = this.items[i];
    this.scene.remove(item.mesh);
    (item.mesh.material as THREE.Material).dispose();
    this.items.splice(i, 1);
  }
}
