export interface Recipe {
  grid: (number | null)[][];
  result: { type: number; count: number };
  gridSize: 2 | 3;
}
