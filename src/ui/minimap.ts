/**
 * @file minimap.ts
 * @description Top-down minimap canvas toggled with M, painting top blocks around the player
 * @author Tomi-Tom
 */

import type { ChunkManager } from '../world/chunk/chunkManager';
import { worldToChunk, worldToLocal } from '../world/chunk/chunkCoord';
import { BlockType } from '../world/block/blockType';
import { CHUNK_HEIGHT } from '../core/utils/constants';

const MAP_SIZE = 128;
const UPDATE_INTERVAL = 0.5;

let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let visible = false;
let timeSinceUpdate = 0;

const BLOCK_COLORS: Partial<Record<BlockType, [number, number, number]>> = {
  [BlockType.GRASS]: [76, 153, 0],
  [BlockType.SNOW_GRASS]: [200, 220, 230],
  [BlockType.DIRT]: [134, 96, 67],
  [BlockType.STONE]: [128, 128, 128],
  [BlockType.SAND]: [219, 211, 160],
  [BlockType.RED_SAND]: [190, 120, 60],
  [BlockType.WATER]: [40, 100, 200],
  [BlockType.FLOWING_WATER]: [40, 100, 200],
  [BlockType.LEAVES_OAK]: [40, 100, 20],
  [BlockType.LEAVES_BIRCH]: [60, 120, 40],
  [BlockType.LEAVES_SPRUCE]: [30, 80, 30],
  [BlockType.WOOD_OAK]: [100, 70, 40],
  [BlockType.WOOD_BIRCH]: [180, 170, 150],
  [BlockType.WOOD_SPRUCE]: [70, 50, 30],
  [BlockType.SNOW]: [240, 245, 250],
  [BlockType.SNOW_BLOCK]: [240, 245, 250],
  [BlockType.ICE]: [150, 200, 240],
  [BlockType.COBBLESTONE]: [110, 110, 110],
  [BlockType.PLANKS_OAK]: [160, 130, 80],
  [BlockType.LAVA]: [220, 100, 20],
  [BlockType.BEDROCK]: [50, 50, 50],
  [BlockType.GRAVEL]: [140, 135, 130],
  [BlockType.CACTUS]: [50, 130, 40],
  [BlockType.GLASS]: [200, 220, 240],
  [BlockType.TNT]: [200, 50, 50],
};

export function initMinimap(): void {
  canvas = document.getElementById('minimap') as HTMLCanvasElement | null;
  if (!canvas) return;
  ctx = canvas.getContext('2d');
  setupKeyListener();
}

function setupKeyListener(): void {
  document.addEventListener('keydown', (e) => {
    if (e.code === 'KeyM' && !e.repeat) toggleMinimap();
  });
}

export function toggleMinimap(): void {
  visible = !visible;
  if (canvas) canvas.style.display = visible ? 'block' : 'none';
  timeSinceUpdate = UPDATE_INTERVAL;
}

export function isMinimapVisible(): boolean {
  return visible;
}

export function updateMinimap(
  cm: ChunkManager,
  playerX: number,
  playerZ: number,
  dt: number,
): void {
  if (!visible || !ctx || !canvas) return;
  timeSinceUpdate += dt;
  if (timeSinceUpdate < UPDATE_INTERVAL) return;
  timeSinceUpdate = 0;
  renderMap(cm, playerX, playerZ);
}

function renderMap(cm: ChunkManager, px: number, pz: number): void {
  if (!ctx) return;
  const imgData = ctx.createImageData(MAP_SIZE, MAP_SIZE);
  const half = MAP_SIZE >> 1;
  const startX = Math.floor(px) - half;
  const startZ = Math.floor(pz) - half;
  fillPixels(cm, imgData, startX, startZ);
  ctx.putImageData(imgData, 0, 0);
  drawPlayerDot(ctx, half, half);
  drawNorthIndicator(ctx);
}

function fillPixels(cm: ChunkManager, imgData: ImageData, startX: number, startZ: number): void {
  for (let pz = 0; pz < MAP_SIZE; pz++) {
    for (let px = 0; px < MAP_SIZE; px++) {
      const wx = startX + px;
      const wz = startZ + pz;
      const block = getTopBlock(cm, wx, wz);
      const color = BLOCK_COLORS[block] ?? [100, 100, 100];
      const idx = (pz * MAP_SIZE + px) * 4;
      imgData.data[idx] = color[0];
      imgData.data[idx + 1] = color[1];
      imgData.data[idx + 2] = color[2];
      imgData.data[idx + 3] = 220;
    }
  }
}

function getTopBlock(cm: ChunkManager, wx: number, wz: number): BlockType {
  const cx = worldToChunk(wx),
    cz = worldToChunk(wz);
  const chunk = cm.get(cx, cz);
  if (!chunk) return BlockType.AIR;
  const lx = worldToLocal(wx),
    lz = worldToLocal(wz);
  for (let y = CHUNK_HEIGHT - 1; y >= 0; y--) {
    const b = chunk.getBlock(lx, y, lz);
    if (b !== BlockType.AIR) return b;
  }
  return BlockType.AIR;
}

function drawPlayerDot(c: CanvasRenderingContext2D, cx: number, cz: number): void {
  c.fillStyle = '#ff2222';
  c.fillRect(cx - 1, cz - 1, 3, 3);
  c.strokeStyle = '#000';
  c.lineWidth = 0.5;
  c.strokeRect(cx - 1, cz - 1, 3, 3);
}

function drawNorthIndicator(c: CanvasRenderingContext2D): void {
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.moveTo(MAP_SIZE / 2, 2);
  c.lineTo(MAP_SIZE / 2 - 4, 8);
  c.lineTo(MAP_SIZE / 2 + 4, 8);
  c.closePath();
  c.fill();
}
