/**
 * Generic spatial hash for fast entity lookups by position.
 * Uses a flat grid keyed by cell coordinates on the XZ plane.
 *
 * @author Tomi-Tom
 */
export class SpatialHash<T> {
  private cellSize: number;
  private cells: Map<string, Set<T>>;
  private entityCell: Map<T, string>;

  constructor(cellSize: number) {
    this.cellSize = cellSize;
    this.cells = new Map();
    this.entityCell = new Map();
  }

  private cellKey(x: number, z: number): string {
    return `${Math.floor(x / this.cellSize)},${Math.floor(z / this.cellSize)}`;
  }

  insert(entity: T, x: number, _y: number, z: number): void {
    const key = this.cellKey(x, z);
    let cell = this.cells.get(key);
    if (!cell) {
      cell = new Set();
      this.cells.set(key, cell);
    }
    cell.add(entity);
    this.entityCell.set(entity, key);
  }

  remove(entity: T): void {
    const key = this.entityCell.get(entity);
    if (key === undefined) return;
    const cell = this.cells.get(key);
    if (cell) {
      cell.delete(entity);
      if (cell.size === 0) {
        this.cells.delete(key);
      }
    }
    this.entityCell.delete(entity);
  }

  update(
    entity: T,
    oldX: number,
    _oldY: number,
    oldZ: number,
    newX: number,
    newY: number,
    newZ: number,
  ): void {
    const oldKey = this.cellKey(oldX, oldZ);
    const newKey = this.cellKey(newX, newZ);
    if (oldKey === newKey) return;
    this.remove(entity);
    this.insert(entity, newX, newY, newZ);
  }

  /**
   * Returns all entities whose cell overlaps the axis-aligned square
   * [cx - radius, cx + radius] x [cz - radius, cz + radius].
   *
   * NOTE — this is the original "broad-phase" implementation: it can
   * return entities up to `cellSize × √2` outside the requested radius
   * on the corners of the queried square. Callers that need the strict
   * disk are now expected to use queryRadius(...) (Phase 3.2.4) which
   * applies a true distance² filter using a position callback.
   */
  query(cx: number, _cy: number, cz: number, radius: number): T[] {
    const minCellX = Math.floor((cx - radius) / this.cellSize);
    const maxCellX = Math.floor((cx + radius) / this.cellSize);
    const minCellZ = Math.floor((cz - radius) / this.cellSize);
    const maxCellZ = Math.floor((cz + radius) / this.cellSize);

    const result: T[] = [];
    for (let cx2 = minCellX; cx2 <= maxCellX; cx2++) {
      for (let cz2 = minCellZ; cz2 <= maxCellZ; cz2++) {
        const key = `${cx2},${cz2}`;
        const cell = this.cells.get(key);
        if (cell) {
          for (const entity of cell) {
            result.push(entity);
          }
        }
      }
    }
    return result;
  }

  /**
   * Strict disk query — Phase 3.2.4. Calls the position callback once per
   * cell-overlapping candidate and keeps only those within `radius` (XZ
   * distance). The audit flagged the broad-phase query() above as
   * surprising for code that wanted "everything within N blocks";
   * queryRadius answers that question precisely.
   *
   * @param getPos  Callback returning the candidate's (x, z). Cheaper than
   *                making SpatialHash store positions itself, and lets the
   *                caller use whatever component store it already has.
   */
  queryRadius(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    getPos: (entity: T) => { x: number; z: number } | null,
  ): T[] {
    const r2 = radius * radius;
    const candidates = this.query(cx, cy, cz, radius);
    const out: T[] = [];
    for (const c of candidates) {
      const p = getPos(c);
      if (!p) continue;
      const dx = p.x - cx;
      const dz = p.z - cz;
      if (dx * dx + dz * dz <= r2) out.push(c);
    }
    return out;
  }

  clear(): void {
    this.cells.clear();
    this.entityCell.clear();
  }
}
