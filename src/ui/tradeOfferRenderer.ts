/**
 * @file tradeOfferRenderer.ts
 * @description Renders villager trade offer rows with input/output icons and selection callback
 * @author Tomi-Tom
 */

// ─── Trade offer list rendering ──────────────────────────────────────────────
import type { TradeOffer } from '../gameplay/data/professionData';
import { getItemIconDataUrl } from './itemIcons';
import { getAtlasCanvas } from '../render/textureAtlas';
import { BLOCK_NAMES } from './blockNames';

function createIcon(blockType: number, atlas: HTMLCanvasElement): HTMLImageElement {
  const img = document.createElement('img');
  img.src = getItemIconDataUrl(blockType, atlas);
  img.className = 'trade-offer-icon';
  return img;
}

function buildOfferRow(
  offer: TradeOffer,
  selected: boolean,
  atlas: HTMLCanvasElement | null,
): HTMLElement {
  const row = document.createElement('div');
  row.className = 'trade-offer' + (selected ? ' trade-selected' : '');
  if (atlas) row.appendChild(createIcon(offer.inputItem, atlas));
  const inName = BLOCK_NAMES[offer.inputItem] ?? `#${offer.inputItem}`;
  const txt = document.createElement('span');
  txt.textContent = `${offer.inputCount}x ${inName}`;
  row.appendChild(txt);
  const arrow = document.createElement('span');
  arrow.className = 'trade-offer-arrow';
  arrow.textContent = '\u2192';
  row.appendChild(arrow);
  if (atlas) row.appendChild(createIcon(offer.outputItem, atlas));
  const outName = BLOCK_NAMES[offer.outputItem] ?? `#${offer.outputItem}`;
  const outTxt = document.createElement('span');
  outTxt.textContent = `${offer.outputCount}x ${outName}`;
  row.appendChild(outTxt);
  return row;
}

export function renderOfferList(
  container: HTMLElement,
  offers: TradeOffer[],
  selectedIdx: number,
  onSelect: (idx: number) => void,
): void {
  container.innerHTML = '';
  const atlas = getAtlasCanvas();
  for (let i = 0; i < offers.length; i++) {
    const row = buildOfferRow(offers[i], i === selectedIdx, atlas);
    const idx = i;
    row.addEventListener('click', (e) => {
      e.stopPropagation();
      onSelect(idx);
    });
    container.appendChild(row);
  }
}
