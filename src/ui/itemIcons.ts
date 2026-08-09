/**
 * @file itemIcons.ts
 * @description Item icon cache: sprite PNGs for items, isometric atlas renders for blocks
 * @author Tomi-Tom
 */

import { BlockType } from '../world/block/blockType';
import { getFaceTextureIndex, TEXTURES_PER_ROW, S } from '../render/textureAtlas';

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
  [BlockType.LEATHER_HELMET]: 'leather_helmet',
  [BlockType.LEATHER_CHESTPLATE]: 'leather_chestplate',
  [BlockType.LEATHER_LEGGINGS]: 'leather_leggings',
  [BlockType.LEATHER_BOOTS]: 'leather_boots',
  [BlockType.IRON_HELMET]: 'iron_helmet',
  [BlockType.IRON_CHESTPLATE]: 'iron_chestplate',
  [BlockType.IRON_LEGGINGS]: 'iron_leggings',
  [BlockType.IRON_BOOTS]: 'iron_boots',
  [BlockType.GOLD_HELMET]: 'gold_helmet',
  [BlockType.GOLD_CHESTPLATE]: 'gold_chestplate',
  [BlockType.GOLD_LEGGINGS]: 'gold_leggings',
  [BlockType.GOLD_BOOTS]: 'gold_boots',
  [BlockType.DIAMOND_HELMET]: 'diamond_helmet',
  [BlockType.DIAMOND_CHESTPLATE]: 'diamond_chestplate',
  [BlockType.DIAMOND_LEGGINGS]: 'diamond_leggings',
  [BlockType.DIAMOND_BOOTS]: 'diamond_boots',
  [BlockType.RAW_BEEF]: 'raw_beef',
  [BlockType.COOKED_BEEF]: 'cooked_beef',
  [BlockType.RAW_PORK]: 'raw_pork',
  [BlockType.COOKED_PORK]: 'cooked_pork',
  [BlockType.RAW_CHICKEN]: 'raw_chicken',
  [BlockType.COOKED_CHICKEN]: 'cooked_chicken',
  [BlockType.BREAD]: 'bread',
  [BlockType.APPLE]: 'apple',
  [BlockType.LEATHER]: 'leather',
  [BlockType.FEATHER]: 'feather',
  [BlockType.STRING]: 'string',
  [BlockType.BONE]: 'bone',
  [BlockType.ROTTEN_FLESH]: 'rotten_flesh',
  [BlockType.GUNPOWDER]: 'gunpowder',
  [BlockType.FLINT]: 'flint',
  [BlockType.WHEAT_SEEDS]: 'wheat_seeds',
  [BlockType.WHEAT]: 'wheat',
  [BlockType.ARROW]: 'arrow',
  [BlockType.BOW]: 'bow',
  [BlockType.SHIELD]: 'shield',
};

// ─── Fallback colors for items without sprite files ─────────────────────────
const ITEM_FALLBACK_COLORS: Record<string, string> = {
  raw_beef: '#b43232',
  cooked_beef: '#783c1e',
  raw_pork: '#c87878',
  cooked_pork: '#8c5028',
  raw_chicken: '#e6beaa',
  cooked_chicken: '#a06432',
  bread: '#c8a050',
  apple: '#c81e1e',
  rotten_flesh: '#64783c',
  leather: '#a06432',
  feather: '#dcdcdc',
  string: '#c8c8c8',
  bone: '#e6e6dc',
  gunpowder: '#505050',
  flint: '#3c3c46',
  wheat_seeds: '#648c32',
  wheat: '#c8b450',
  arrow: '#a0a0a0',
  bow: '#785028',
  shield: '#6464b4',
};

function generateFallbackIcon(name: string): string {
  const color = ITEM_FALLBACK_COLORS[name];
  if (!color) return '';
  const cvs = document.createElement('canvas');
  cvs.width = ICON_SIZE;
  cvs.height = ICON_SIZE;
  const ctx = cvs.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = color;
  ctx.fillRect(12, 8, 40, 48);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(12, 8, 40, 16);
  return cvs.toDataURL();
}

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
        resolve(generateFallbackIcon(name));
        return;
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, ICON_SIZE, ICON_SIZE);
      resolve(cvs.toDataURL());
    };
    img.onerror = () => resolve(generateFallbackIcon(name));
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

function getTexPixelPos(texIdx: number): [number, number] {
  const col = texIdx % TEXTURES_PER_ROW;
  const row = Math.floor(texIdx / TEXTURES_PER_ROW);
  return [col * S, row * S];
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
  const bt = blockType as BlockType;
  const [topX, topY] = getTexPixelPos(getFaceTextureIndex(bt, 0));
  const [frontX, frontY] = getTexPixelPos(getFaceTextureIndex(bt, 2));
  const [rightX, rightY] = getTexPixelPos(getFaceTextureIndex(bt, 5));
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
