/**
 * @file tradeUI.ts
 * @description Villager trading overlay: offer list, input/output slots and trade XP tracking
 * @author Tomi-Tom
 */

// ─── Trade UI for villager trading ───────────────────────────────────────────
import { queryEntities } from '../core/ecs/query';
import { playerTags } from '../gameplay/components/playerTag';
import { inventories, type Inventory, type InventorySlot } from '../gameplay/components/inventory';
import { villagerTags } from '../gameplay/components/villagerTag';
import { PROFESSION_DATA, type TradeOffer } from '../gameplay/data/professionData';
import type { Profession } from '../gameplay/components/villagerTag';
import {
  renderSlot,
  swapOrMerge,
  rightClickSlot,
  returnCursor,
  renderCursor,
  addToInv,
} from './slotRenderer';
import { mkSlot, buildSlotSection } from './craftingTableBuilder';
import { renderOfferList } from './tradeOfferRenderer';

const S0 = 0,
  SC = 27,
  H0 = 27,
  HC = 9;

export class TradeUI {
  private _isOpen = false;
  private villagerEntity: number | null = null;
  private selectedOffer = -1;
  private offers: TradeOffer[] = [];
  private inputSlot: InventorySlot | null = null;
  private cursor: InventorySlot | null = null;
  private readonly overlay: HTMLElement;
  private readonly cursorEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly offersEl: HTMLElement;
  private readonly inputEl: HTMLElement;
  private readonly outputEl: HTMLElement;
  private readonly stEls: HTMLElement[] = [];
  private readonly hbEls: HTMLElement[] = [];
  private readonly onResume: () => void;

  constructor(onResume: () => void) {
    this.onResume = onResume;
    this.overlay = document.getElementById('screen-trade') ?? document.createElement('div');
    this.cursorEl = document.getElementById('trade-cursor') ?? document.createElement('div');
    this.titleEl = document.getElementById('trade-title') ?? document.createElement('span');
    this.offersEl = document.getElementById('trade-offers') ?? document.createElement('div');
    this.inputEl = document.getElementById('trade-input') ?? document.createElement('div');
    this.outputEl = document.getElementById('trade-output') ?? document.createElement('div');
    this.inputEl.classList.add('inv-slot');
    this.outputEl.classList.add('inv-slot');
    this.buildSlots();
    this.bindEvents();
  }

  get isOpen(): boolean {
    return this._isOpen;
  }

  open(entity: number, profession: Profession, level: number): void {
    this.villagerEntity = entity;
    this.selectedOffer = -1;
    this.inputSlot = null;
    this.cursor = null;
    const data = profession !== 'none' ? PROFESSION_DATA[profession] : undefined;
    this.offers = [];
    if (data) {
      for (let l = 1; l <= level; l++) {
        const t = data.trades[l];
        if (t) this.offers.push(...t);
      }
    }
    const cap = profession.charAt(0).toUpperCase() + profession.slice(1);
    this.titleEl.textContent = `${cap} (Level ${level})`;
    this._isOpen = true;
    this.overlay.classList.remove('hidden');
    this.renderOffers();
    this.refresh();
  }

  close(): void {
    this._close();
    this.onResume();
  }
  closeForPause(): void {
    this._close();
  }

  private _close(): void {
    this._isOpen = false;
    this.overlay.classList.add('hidden');
    const inv = this.getInv();
    if (this.inputSlot && inv) addToInv(inv, this.inputSlot.type, this.inputSlot.count);
    this.inputSlot = null;
    this.cursor = returnCursor(this.cursor, inv);
  }

  private buildSlots(): void {
    const tipEl = document.getElementById('trade-tooltip');
    buildSlotSection('trade-inv-storage', this.stEls, S0, SC, (si) => this.mkInvSlot(si, tipEl));
    buildSlotSection('trade-inv-hotbar', this.hbEls, H0, HC, (si) => this.mkInvSlot(si, tipEl));
  }

  private mkInvSlot(si: number, tipEl: HTMLElement | null): HTMLElement {
    return mkSlot(
      (e) => {
        e.stopPropagation();
        this.onInvClick(si);
      },
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.onInvRight(si);
      },
      () => this.getInv()?.slots[si] ?? null,
      tipEl,
    );
  }

  private bindEvents(): void {
    this.overlay.addEventListener('mousemove', (e) => {
      this.cursorEl.style.left = `${e.clientX - 18}px`;
      this.cursorEl.style.top = `${e.clientY - 18}px`;
    });
    this.overlay.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('.ct-panel')) {
        this.cursor = returnCursor(this.cursor, this.getInv());
        this.refresh();
      }
    });
    this.inputEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onInputClick();
    });
    this.outputEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onOutputClick();
    });
  }

  private renderOffers(): void {
    renderOfferList(this.offersEl, this.offers, this.selectedOffer, (i) => this.selectOffer(i));
  }

  private selectOffer(idx: number): void {
    this.selectedOffer = idx;
    this.renderOffers();
    this.refresh();
  }

  private onInputClick(): void {
    this.cursor = swapOrMerge(this.cursor, this.inputSlot, (s) => {
      this.inputSlot = s;
    });
    this.refresh();
  }

  private onOutputClick(): void {
    const offer = this.selectedOffer >= 0 ? this.offers[this.selectedOffer] : null;
    if (!offer || !this.inputSlot) return;
    if (this.inputSlot.type !== offer.inputItem || this.inputSlot.count < offer.inputCount) return;
    if (this.cursor && this.cursor.type !== offer.outputItem) return;
    if (this.cursor && this.cursor.count + offer.outputCount > 64) return;
    this.inputSlot.count -= offer.inputCount;
    if (this.inputSlot.count <= 0) this.inputSlot = null;
    this.cursor = this.cursor
      ? { type: offer.outputItem, count: this.cursor.count + offer.outputCount }
      : { type: offer.outputItem, count: offer.outputCount };
    this.incrementTradeXp();
    this.refresh();
  }

  private incrementTradeXp(): void {
    if (this.villagerEntity === null) return;
    const tag = villagerTags.get(this.villagerEntity);
    if (tag) tag.tradeXp += 1;
  }

  private onInvClick(si: number): void {
    const inv = this.getInv();
    if (!inv) return;
    this.cursor = swapOrMerge(this.cursor, inv.slots[si], (s) => {
      inv.slots[si] = s;
    });
    this.refresh();
  }

  private onInvRight(si: number): void {
    const inv = this.getInv();
    if (!inv || !this.cursor) return;
    this.cursor = rightClickSlot(this.cursor, inv.slots[si], (s) => {
      inv.slots[si] = s;
    });
    this.refresh();
  }

  private refresh(): void {
    const inv = this.getInv();
    renderSlot(this.inputEl, this.inputSlot);
    const offer = this.selectedOffer >= 0 ? this.offers[this.selectedOffer] : null;
    const canTrade = !!(
      offer &&
      this.inputSlot &&
      this.inputSlot.type === offer.inputItem &&
      this.inputSlot.count >= offer.inputCount
    );
    renderSlot(
      this.outputEl,
      canTrade && offer ? { type: offer.outputItem, count: offer.outputCount } : null,
    );
    for (let i = 0; i < SC; i++) renderSlot(this.stEls[i], inv?.slots[S0 + i] ?? null);
    for (let i = 0; i < HC; i++) renderSlot(this.hbEls[i], inv?.slots[H0 + i] ?? null);
    renderCursor(this.cursorEl, this.cursor);
  }

  private getInv(): Inventory | undefined {
    const p = queryEntities([playerTags, inventories]);
    return p.length > 0 ? inventories.get(p[0]) : undefined;
  }
}
