/**
 * Generic spatial hash for fast entity lookups by position.
 * Uses a flat grid keyed by cell coordinates on the XZ plane.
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

  clear(): void {
    this.cells.clear();
    this.entityCell.clear();
  }
}
