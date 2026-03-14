// ─── ItemIcons — extracts block face textures for UI display ─────────────────
import { getAtlasIndex } from '../world/block/blockRegistry';
import { BLOCKS_PER_ROW, NET_COLS, NET_ROWS } from '../render/textureAtlas';

const ICON_SIZE = 32;
const TILE_SIZE = 16;
const iconCache = new Map<number, string>();

export function getItemIconDataUrl(
  blockType: number,
  atlasCanvas: HTMLCanvasElement,
): string {
  const cached = iconCache.get(blockType);
  if (cached) return cached;
  const url = extractFrontFace(blockType, atlasCanvas);
  iconCache.set(blockType, url);
  return url;
}

function extractFrontFace(
  blockType: number,
  atlasCanvas: HTMLCanvasElement,
): string {
  const idx = getAtlasIndex(blockType);
  if (idx < 0) return '';
  const [sx, sy] = getFrontFacePixelPos(idx);
  return renderIcon(atlasCanvas, sx, sy);
}

function getFrontFacePixelPos(idx: number): [number, number] {
  const cellCol = idx % BLOCKS_PER_ROW;
  const cellRow = Math.floor(idx / BLOCKS_PER_ROW);
  // Front face is at net position (1, 1) within the cell
  const sx = (cellCol * NET_COLS + 1) * TILE_SIZE;
  const sy = (cellRow * NET_ROWS + 1) * TILE_SIZE;
  return [sx, sy];
}

function renderIcon(
  source: HTMLCanvasElement,
  sx: number,
  sy: number,
): string {
  const c = document.createElement('canvas');
  c.width = ICON_SIZE;
  c.height = ICON_SIZE;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, sx, sy, TILE_SIZE, TILE_SIZE, 0, 0, ICON_SIZE, ICON_SIZE);
  return c.toDataURL();
}

export function clearIconCache(): void {
  iconCache.clear();
}
