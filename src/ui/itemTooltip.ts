/**
 * Item tooltip: shows name, durability, damage/protection on inventory hover.
 *
 * @author Tomi-Tom
 */

import { BlockType } from '../world/block/blockType';
import { createDisposer, type Disposable } from './utils/disposable';

let tooltip: HTMLDivElement | null = null;
let disposer: Disposable | null = null;

/** Block name mapping for tooltips */
const ITEM_NAMES: Partial<Record<number, string>> = {
  [BlockType.GRASS]: "Bloc d'herbe",
  [BlockType.DIRT]: 'Terre',
  [BlockType.STONE]: 'Pierre',
  [BlockType.COBBLESTONE]: 'Pierre taillée',
  [BlockType.WOOD_OAK]: 'Bûche de chêne',
  [BlockType.PLANKS_OAK]: 'Planches de chêne',
  [BlockType.SAND]: 'Sable',
  [BlockType.GRAVEL]: 'Gravier',
  [BlockType.IRON_ORE]: 'Minerai de fer',
  [BlockType.GOLD_ORE]: "Minerai d'or",
  [BlockType.DIAMOND_ORE]: 'Minerai de diamant',
  [BlockType.COAL_ORE]: 'Minerai de charbon',
  [BlockType.GLASS]: 'Verre',
  [BlockType.TORCH]: 'Torche',
  [BlockType.CRAFTING_TABLE]: 'Établi',
  [BlockType.FURNACE]: 'Four',
};

/** Tool damage values */
const TOOL_DAMAGE: Partial<Record<number, number>> = {
  [BlockType.WOODEN_SWORD]: 4,
  [BlockType.STONE_SWORD]: 5,
  [BlockType.IRON_SWORD]: 6,
  [BlockType.DIAMOND_SWORD]: 7,
  [BlockType.WOODEN_PICKAXE]: 2,
  [BlockType.STONE_PICKAXE]: 3,
  [BlockType.IRON_PICKAXE]: 4,
  [BlockType.DIAMOND_PICKAXE]: 5,
};

export function initItemTooltip(): void {
  if (tooltip) return; // already initialised
  tooltip = document.createElement('div');
  tooltip.id = 'item-tooltip';
  tooltip.style.cssText =
    'position:fixed;z-index:50;pointer-events:none;display:none;' +
    'background:rgba(16,0,32,0.92);border:2px solid #5a2d82;border-radius:4px;' +
    'padding:6px 10px;font-family:monospace;color:#fff;font-size:12px;' +
    'box-shadow:0 2px 8px rgba(0,0,0,0.6);max-width:220px;';
  document.body.appendChild(tooltip);

  // Track mouse for positioning. Wrapped in Disposable so disposeItemTooltip
  // can detach it on world exit (was a leak across in/out cycles).
  disposer = createDisposer();
  disposer.listen(document, 'mousemove', (ev) => {
    const e = ev as MouseEvent;
    if (tooltip && tooltip.style.display !== 'none') {
      tooltip.style.left = `${e.clientX + 14}px`;
      tooltip.style.top = `${e.clientY + 14}px`;
    }
  });
}

/** Detach the tooltip and its listener. Call on world exit. */
export function disposeItemTooltip(): void {
  disposer?.dispose();
  disposer = null;
  tooltip?.remove();
  tooltip = null;
}

/** Show tooltip for a given item. Call on slot hover. */
export function showItemTooltip(
  blockType: number,
  count: number,
  durability?: number,
  maxDurability?: number,
  totalCount?: number,
): void {
  if (!tooltip) return;

  const name = ITEM_NAMES[blockType] ?? `Bloc #${blockType}`;
  let html = `<div style="color:#aaf;font-weight:bold;">${name}</div>`;

  if (count > 1) {
    html += `<div style="color:#888;">x${count}</div>`;
  }

  if (totalCount !== undefined && totalCount > count) {
    html += `<div style="color:#8af;">Total: ${totalCount}</div>`;
  }

  const damage = TOOL_DAMAGE[blockType];
  if (damage !== undefined) {
    html += `<div style="color:#f88;margin-top:2px;">⚔ Dégâts: +${damage}</div>`;
  }

  if (durability !== undefined && maxDurability !== undefined) {
    const pct = Math.round((durability / maxDurability) * 100);
    const color = pct > 50 ? '#8f8' : pct > 25 ? '#ff8' : '#f88';
    html += `<div style="color:${color};margin-top:2px;">🛡 Durabilité: ${durability}/${maxDurability} (${pct}%)</div>`;
  }

  tooltip.innerHTML = html;
  tooltip.style.display = 'block';
}

/** Hide the tooltip. Call on slot mouse leave. */
export function hideItemTooltip(): void {
  if (tooltip) tooltip.style.display = 'none';
}
