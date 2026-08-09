/**
 * Maintains a per-tick spatial hash of all mob entities so that
 * nearby-entity lookups are O(1) amortized instead of O(n).
 *
 * @author Tomi-Tom
 */
import type { System } from '../../core/ecs/system';
import { SpatialHash } from '../../core/utils/spatialHash';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { mobTags } from '../components/mobTag';

/** Cell size chosen to cover typical detection ranges (16 blocks). */
const CELL_SIZE = 16;

const spatialHash = new SpatialHash<number>(CELL_SIZE);

/**
 * Rebuild the spatial hash with current mob positions.
 * Called once per tick before AI / ecosystem systems run.
 */
export function updateSpatialIndex(): void {
  spatialHash.clear();
  const entities = queryEntities([transforms, mobTags]);
  for (const e of entities) {
    const tf = transforms.get(e);
    if (tf) spatialHash.insert(e, tf.x, tf.y, tf.z);
  }
}

/**
 * Return entity ids whose spatial-hash cell overlaps the
 * axis-aligned square centred at (x, z) with the given radius.
 */
export function getNearbyEntities(x: number, z: number, radius: number): number[] {
  return spatialHash.query(x, 0, z, radius);
}

export function createEntitySpatialIndexSystem(): System {
  return {
    name: 'entitySpatialIndex',
    update(_dt: number): void {
      updateSpatialIndex();
    },
  };
}
