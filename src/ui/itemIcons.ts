import { getAtlasIndex } from '../world/block/blockRegistry';
import { BLOCKS_PER_ROW, NET_COLS, NET_ROWS } from '../render/textureAtlas';

const ICON_SIZE = 32,
  TILE = 16;
const iconCache = new Map<number, string>();

export function getItemIconDataUrl(blockType: number, atlasCanvas: HTMLCanvasElement): string {
  const cached = iconCache.get(blockType);
  if (cached) return cached;
  const url = renderIsometricIcon(blockType, atlasCanvas);
  iconCache.set(blockType, url);
  return url;
}

function getFacePixelPos(idx: number, netCol: number, netRow: number): [number, number] {
  const cellCol = idx % BLOCKS_PER_ROW;
  const cellRow = Math.floor(idx / BLOCKS_PER_ROW);
  return [(cellCol * NET_COLS + netCol) * TILE, (cellRow * NET_ROWS + netRow) * TILE];
}

function drawFace(
  ctx: CanvasRenderingContext2D,
  atlas: HTMLCanvasElement,
  sx: number,
  sy: number,
  a: number,
  b: number,
  c: number,
  d: number,
  e: number,
  f: number,
  shade: number,
): void {
  ctx.save();
  ctx.setTransform(a, b, c, d, e, f);
  ctx.drawImage(atlas, sx, sy, TILE, TILE, 0, 0, TILE, TILE);
  if (shade > 0) {
    ctx.fillStyle = `rgba(0,0,0,${shade})`;
    ctx.fillRect(0, 0, TILE, TILE);
  }
  ctx.restore();
}

function renderIsometricIcon(blockType: number, atlas: HTMLCanvasElement): string {
  const idx = getAtlasIndex(blockType);
  if (idx < 0) return '';
  const [topX, topY] = getFacePixelPos(idx, 1, 0);
  const [frontX, frontY] = getFacePixelPos(idx, 1, 1);
  const [rightX, rightY] = getFacePixelPos(idx, 2, 1);
  const cvs = document.createElement('canvas');
  cvs.width = ICON_SIZE;
  cvs.height = ICON_SIZE;
  const ctx = cvs.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = false;
  drawFace(ctx, atlas, topX, topY, 1, -0.5, 1, 0.5, 0, 8, 0);
  drawFace(ctx, atlas, frontX, frontY, 1, 0.5, 0, 1, 0, 8, 0.25);
  drawFace(ctx, atlas, rightX, rightY, 1, -0.5, 0, 1, 16, 16, 0.4);
  return cvs.toDataURL();
}

export function clearIconCache(): void {
  iconCache.clear();
}
