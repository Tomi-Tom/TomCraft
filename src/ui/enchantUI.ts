/**
 * @file enchantUI.ts
 * @description Enchanting table overlay rolling three enchant options paid with XP levels
 * @author Tomi-Tom
 */

// ─── Enchantment Table UI ─────────────────────────────────────────────────────
import { queryEntities } from '../core/ecs/query';
import { playerTags } from '../gameplay/components/playerTag';
import { inventories, type Inventory, type InventorySlot } from '../gameplay/components/inventory';
import { experiences } from '../gameplay/components/experience';
import { renderSlot, swapOrMerge, returnCursor, renderCursor } from './slotRenderer';
import { mkSlot, buildSlotSection } from './craftingTableBuilder';
import {
  isEnchantable,
  getRandomEnchant,
  ENCHANTS,
  romanNumeral,
} from '../gameplay/data/enchantments';

const S0 = 0,
  SC = 27,
  H0 = 27,
  HC = 9;

interface EnchantOption {
  key: string;
  level: number;
  cost: number;
}

export class EnchantUI {
  private _isOpen = false;
  private inputSlot: InventorySlot | null = null;
  private cursor: InventorySlot | null = null;
  private options: EnchantOption[] = [];
  private readonly overlay: HTMLElement;
  private readonly cursorEl: HTMLElement;
  private readonly tipEl: HTMLElement | null;
  private inputEl: HTMLElement | null = null;
  private readonly optionEls: HTMLElement[] = [];
  private readonly stEls: HTMLElement[] = [];
  private readonly hbEls: HTMLElement[] = [];
  private readonly onResume: () => void;

  constructor(onResume: () => void) {
    this.onResume = onResume;
    this.overlay = document.getElementById('screen-enchant') ?? document.createElement('div');
    this.cursorEl = document.getElementById('enchant-cursor') ?? document.createElement('div');
    this.tipEl = document.getElementById('enchant-tooltip');
    this.buildAll();
    this.bindMouse();
  }

  get isOpen(): boolean {
    return this._isOpen;
  }

  open(): void {
    this._isOpen = true;
    this.overlay.classList.remove('hidden');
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
    this.returnInput();
    this.cursor = returnCursor(this.cursor, this.getInv());
  }

  private returnInput(): void {
    if (this.inputSlot) {
      const inv = this.getInv();
      if (inv) {
        for (let i = 0; i < inv.slots.length; i++) {
          if (!inv.slots[i]) {
            inv.slots[i] = this.inputSlot;
            break;
          }
        }
      }
      this.inputSlot = null;
    }
    this.options = [];
  }

  private bindMouse(): void {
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
  }

  private buildAll(): void {
    this.buildInput();
    this.buildOptions();
    buildSlotSection('enchant-inv-storage', this.stEls, S0, SC, (si) => this.mkInvSlot(si));
    buildSlotSection('enchant-inv-hotbar', this.hbEls, H0, HC, (si) => this.mkInvSlot(si));
  }

  private buildInput(): void {
    const ct = document.getElementById('enchant-input');
    if (!ct) return;
    this.inputEl = mkSlot(
      (e) => {
        e.stopPropagation();
        this.onInputClick();
      },
      (e) => {
        e.preventDefault();
        e.stopPropagation();
      },
      () => this.inputSlot,
      this.tipEl,
    );
    ct.appendChild(this.inputEl);
  }

  private buildOptions(): void {
    const ct = document.getElementById('enchant-options');
    if (!ct) return;
    for (let i = 0; i < 3; i++) {
      const el = document.createElement('div');
      el.className = 'enchant-option';
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onOptionClick(i);
      });
      ct.appendChild(el);
      this.optionEls.push(el);
    }
  }

  private onInputClick(): void {
    this.cursor = swapOrMerge(this.cursor, this.inputSlot, (s) => {
      this.inputSlot = s;
    });
    this.generateOptions();
    this.refresh();
  }

  private generateOptions(): void {
    this.options = [];
    if (!this.inputSlot || !isEnchantable(this.inputSlot.type)) return;
    const base = Date.now();
    for (let i = 0; i < 3; i++) {
      const seed = base + i * 7919;
      const ench = getRandomEnchant(this.inputSlot.type, seed);
      if (!ench) continue;
      this.options.push({ key: ench.key, level: ench.level, cost: ench.level });
    }
  }

  private onOptionClick(idx: number): void {
    const opt = this.options[idx];
    if (!opt || !this.inputSlot) return;
    const exp = this.getExp();
    if (!exp || exp.level < opt.cost) return;

    if (!this.inputSlot.enchantments) this.inputSlot.enchantments = {};
    const existing = this.inputSlot.enchantments[opt.key] ?? 0;
    this.inputSlot.enchantments[opt.key] = Math.max(existing, opt.level);

    exp.level -= opt.cost;
    exp.xp = this.computeXpForLevel(exp.level);
    this.generateOptions();
    this.refresh();
  }

  private computeXpForLevel(level: number): number {
    return Math.floor(level * level * 1.5 + level * 6);
  }

  private mkInvSlot(si: number): HTMLElement {
    return mkSlot(
      (e) => {
        e.stopPropagation();
        this.onInvClick(si);
      },
      (e) => {
        e.preventDefault();
        e.stopPropagation();
      },
      () => this.getInv()?.slots[si] ?? null,
      this.tipEl,
    );
  }

  private onInvClick(si: number): void {
    const inv = this.getInv();
    if (!inv) return;
    this.cursor = swapOrMerge(this.cursor, inv.slots[si], (s) => {
      inv.slots[si] = s;
    });
    this.refresh();
  }

  private refresh(): void {
    const inv = this.getInv();
    renderSlot(this.inputEl, this.inputSlot);
    for (let i = 0; i < 3; i++) this.renderOption(i);
    for (let i = 0; i < SC; i++) renderSlot(this.stEls[i], inv?.slots[S0 + i] ?? null);
    for (let i = 0; i < HC; i++) renderSlot(this.hbEls[i], inv?.slots[H0 + i] ?? null);
    renderCursor(this.cursorEl, this.cursor);
  }

  private renderOption(idx: number): void {
    const el = this.optionEls[idx];
    if (!el) return;
    const opt = this.options[idx];
    if (!opt) {
      el.innerHTML = '<span class="enchant-empty">---</span>';
      el.classList.remove('enchant-available');
      return;
    }
    const def = ENCHANTS[opt.key];
    const exp = this.getExp();
    const canAfford = exp ? exp.level >= opt.cost : false;
    el.classList.toggle('enchant-available', canAfford);
    el.innerHTML =
      `<span class="enchant-name">${def.name} ${romanNumeral(opt.level)}</span>` +
      `<span class="enchant-cost">${opt.cost} XP</span>`;
  }

  private getInv(): Inventory | undefined {
    const p = queryEntities([playerTags, inventories]);
    return p.length > 0 ? inventories.get(p[0]) : undefined;
  }

  private getExp(): { xp: number; level: number } | undefined {
    const p = queryEntities([playerTags, experiences]);
    return p.length > 0 ? experiences.get(p[0]) : undefined;
  }
}
