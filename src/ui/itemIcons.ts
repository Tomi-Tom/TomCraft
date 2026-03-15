import { getAtlasIndex } from '../world/block/blockRegistry';
import { BLOCKS_PER_ROW, NET_COLS, NET_ROWS } from '../render/textureAtlas';
import { BlockType } from '../world/block/blockType';

const ICON_SIZE = 64,
  TILE = 32;
const iconCache = new Map<number, string>();

// ─── Item sprite mapping (non-block items) ──────────────────────────────────

const ITEM_SPRITE_MAP: Partial<Record<number, string>> = {
  [BlockType.WOODEN_PICKAXE]: 'wooden_pickaxe',
  [BlockType.WOODEN_AXE]: 'wooden_axe',
  [BlockType.WOODEN_SHOVEL]: 'wooden_shovel',
  [BlockType.WOODEN_SWORD]: 'wooden_sword',
  [BlockType.STONE_PICKAXE]: 'stone_pickaxe',
  [BlockType.STONE_AXE]: 'stone_axe',
  [BlockType.STONE_SHOVEL]: 'stone_shovel',
  [BlockType.STONE_SWORD]: 'stone_sword',
  [BlockType.IRON_PICKAXE]: 'iron_pickaxe',
  [BlockType.IRON_AXE]: 'iron_axe',
  [BlockType.IRON_SHOVEL]: 'iron_shovel',
  [BlockType.IRON_SWORD]: 'iron_sword',
  [BlockType.GOLD_PICKAXE]: 'gold_pickaxe',
  [BlockType.GOLD_AXE]: 'gold_axe',
  [BlockType.GOLD_SHOVEL]: 'gold_shovel',
  [BlockType.GOLD_SWORD]: 'gold_sword',
  [BlockType.DIAMOND_PICKAXE]: 'diamond_pickaxe',
  [BlockType.DIAMOND_AXE]: 'diamond_axe',
  [BlockType.DIAMOND_SHOVEL]: 'diamond_shovel',
  [BlockType.DIAMOND_SWORD]: 'diamond_sword',
  [BlockType.STICK]: 'stick',
  [BlockType.COAL]: 'coal',
  [BlockType.IRON_INGOT]: 'iron_ingot',
  [BlockType.GOLD_INGOT]: 'gold_ingot',
  [BlockType.DIAMOND]: 'diamond',
};

const spriteLoadCache = new Map<string, Promise<string>>();

function loadItemSprite(name: string): Promise<string> {
  const cached = spriteLoadCache.get(name);
  if (cached) return cached;

  const promise = new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const cvs = document.createElement('canvas');
      cvs.width = ICON_SIZE;
      cvs.height = ICON_SIZE;
      const ctx = cvs.getContext('2d');
      if (!ctx) {
        resolve('');
        return;
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, ICON_SIZE, ICON_SIZE);
      resolve(cvs.toDataURL());
    };
    img.onerror = () => resolve('');
    img.src = `/assets/textures/items/${name}.png`;
  });

  spriteLoadCache.set(name, promise);
  return promise;
}

// ─── Public API ──────────────────────────────────────────────────────────────

export function getItemIconDataUrl(blockType: number, atlasCanvas: HTMLCanvasElement): string {
  const cached = iconCache.get(blockType);
  if (cached) return cached;

  // Check if it's an item with a sprite
  const spriteName = ITEM_SPRITE_MAP[blockType];
  if (spriteName) {
    // Start async load, return empty for now (will be cached on next call)
    loadItemSprite(spriteName).then((url) => {
      if (url) iconCache.set(blockType, url);
    });
    return '';
  }

  const url = renderIsometricIcon(blockType, atlasCanvas);
  iconCache.set(blockType, url);
  return url;
}

export async function preloadItemSprites(): Promise<void> {
  const entries = Object.entries(ITEM_SPRITE_MAP);
  await Promise.all(
    entries.map(async ([typeStr, name]) => {
      const url = await loadItemSprite(name ?? '');
      if (url) iconCache.set(Number(typeStr), url);
    }),
  );
}

// ─── Block icon rendering (isometric from atlas) ────────────────────────────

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
  drawFace(ctx, atlas, topX, topY, 1, -0.5, 1, 0.5, 0, 16, 0);
  drawFace(ctx, atlas, frontX, frontY, 1, 0.5, 0, 1, 0, 16, 0.25);
  drawFace(ctx, atlas, rightX, rightY, 1, -0.5, 0, 1, 32, 32, 0.4);
  return cvs.toDataURL();
}

export function clearIconCache(): void {
  iconCache.clear();
}
