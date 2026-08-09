/**
 * Phase 7.A — coverage for src/gameplay/data/professionData.ts.
 *
 * Pure data, but consumed by villager trade UI + AI workstation lookup.
 * The tests pin invariants the trade system relies on (positive counts,
 * positive maxUses, every profession has tier-1 trades, every trade
 * involves the EMERALD currency one way or the other).
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { PROFESSION_DATA } from '../../gameplay/data/professionData';
import { BlockType } from '../../world/block/blockType';

const professions = Object.keys(PROFESSION_DATA) as Array<keyof typeof PROFESSION_DATA>;

describe('PROFESSION_DATA shape', () => {
  it('lists the 6 expected professions', () => {
    expect(professions.sort()).toEqual(
      ['blacksmith', 'butcher', 'cleric', 'farmer', 'fisherman', 'librarian'].sort(),
    );
  });

  it.each(professions)('"%s" has a workBlock and at least tier 1 trades', (p) => {
    const def = PROFESSION_DATA[p];
    expect(def.workBlock).toBeDefined();
    expect(def.trades[1]).toBeDefined();
    expect(def.trades[1]?.length ?? 0).toBeGreaterThan(0);
  });
});

describe('trade invariants (per profession)', () => {
  it.each(professions)('"%s" trade counts and maxUses are positive', (p) => {
    for (const tier of [1, 2, 3]) {
      const trades = PROFESSION_DATA[p].trades[tier] ?? [];
      for (const t of trades) {
        expect(t.inputCount).toBeGreaterThan(0);
        expect(t.outputCount).toBeGreaterThan(0);
        expect(t.maxUses).toBeGreaterThan(0);
      }
    }
  });

  it.each(professions)('"%s" — every trade uses EMERALD on one side', (p) => {
    for (const tier of [1, 2, 3]) {
      const trades = PROFESSION_DATA[p].trades[tier] ?? [];
      for (const t of trades) {
        const hasEmerald = t.inputItem === BlockType.EMERALD || t.outputItem === BlockType.EMERALD;
        expect(hasEmerald).toBe(true);
      }
    }
  });
});

describe('profession-specific spot checks', () => {
  it('farmer works at a FARMLAND block', () => {
    expect(PROFESSION_DATA.farmer.workBlock).toBe(BlockType.FARMLAND);
  });

  it('blacksmith works at a FURNACE', () => {
    expect(PROFESSION_DATA.blacksmith.workBlock).toBe(BlockType.FURNACE);
  });

  it('librarian and cleric both work at the ENCHANTING_TABLE', () => {
    expect(PROFESSION_DATA.librarian.workBlock).toBe(BlockType.ENCHANTING_TABLE);
    expect(PROFESSION_DATA.cleric.workBlock).toBe(BlockType.ENCHANTING_TABLE);
  });

  it('blacksmith tier-3 sells diamond pickaxe', () => {
    const t3 = PROFESSION_DATA.blacksmith.trades[3] ?? [];
    const types = t3.map((t) => t.outputItem);
    expect(types).toContain(BlockType.DIAMOND_PICKAXE);
  });

  it('cleric buys rotten flesh (zombie loot)', () => {
    const t1 = PROFESSION_DATA.cleric.trades[1] ?? [];
    const buysRotten = t1.some(
      (t) => t.inputItem === BlockType.ROTTEN_FLESH && t.outputItem === BlockType.EMERALD,
    );
    expect(buysRotten).toBe(true);
  });
});
