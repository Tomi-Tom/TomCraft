/** Module-level spawn point storage for bed respawn.
 *
 * @author Tomi-Tom
 */

let spawnPoint: { x: number; y: number; z: number } | null = null;

export function getPlayerSpawnPoint(): { x: number; y: number; z: number } | null {
  return spawnPoint;
}

export function setPlayerSpawnPoint(x: number, y: number, z: number): void {
  spawnPoint = { x, y, z };
}

export function clearPlayerSpawnPoint(): void {
  spawnPoint = null;
}
