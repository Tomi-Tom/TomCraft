/**
 * Tests for the unified slot component (Phase 2.9.1). itemIcons is mocked
 * to a fixed data URL so we don't trigger the real icon-rendering pipeline
 * (which expects a Canvas / atlas). The createDisposer integration is
 * verified by checking that listeners detach after dispose.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../ui/itemIcons', () => ({
  getItemIconDataUrl: () => 'data:image/png;base64,fake',
}));
vi.mock('../../render/textureAtlas', () => ({
  getAtlasCanvas: () => document.createElement('canvas'),
}));

import { createSlot, refreshSlot } from '../../ui/components/slot';
import { createDisposer } from '../../ui/utils/disposable';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('createSlot', () => {
  it('renders an empty slot when data is null', () => {
    const el = createSlot({ kind: 'inv', data: null });
    expect(el.classList.contains('inv-slot--inv')).toBe(true);
    expect(el.children).toHaveLength(0);
  });

  it('renders an item with a count > 1', () => {
    const el = createSlot({ kind: 'hotbar', data: { type: 1, count: 5 } });
    expect(el.querySelector('img')).not.toBeNull();
    expect(el.querySelector('.inv-slot-count')?.textContent).toBe('5');
  });

  it('omits the count badge when count = 1', () => {
    const el = createSlot({ kind: 'inv', data: { type: 1, count: 1 } });
    expect(el.querySelector('.inv-slot-count')).toBeNull();
  });

  it('shows a durability bar when partially worn', () => {
    const el = createSlot({
      kind: 'inv',
      data: { type: 50, count: 1, durability: 30, maxDurability: 100 },
    });
    expect(el.querySelector('.inv-slot-durability')).not.toBeNull();
  });

  it('hides the durability bar when full', () => {
    const el = createSlot({
      kind: 'inv',
      data: { type: 50, count: 1, durability: 100, maxDurability: 100 },
    });
    expect(el.querySelector('.inv-slot-durability')).toBeNull();
  });

  it('left-click handler fires on click', () => {
    const fn = vi.fn();
    const el = createSlot({ kind: 'inv', data: { type: 1, count: 1 }, onLeftClick: fn });
    el.dispatchEvent(new MouseEvent('click'));
    expect(fn).toHaveBeenCalled();
  });

  it('shift-click routes to onShiftClick', () => {
    const left = vi.fn();
    const shift = vi.fn();
    const el = createSlot({
      kind: 'inv',
      data: { type: 1, count: 1 },
      onLeftClick: left,
      onShiftClick: shift,
    });
    el.dispatchEvent(new MouseEvent('click', { shiftKey: true }));
    expect(shift).toHaveBeenCalled();
    expect(left).not.toHaveBeenCalled();
  });

  it('right-click handler fires + preventDefault', () => {
    const fn = vi.fn();
    const el = createSlot({ kind: 'inv', data: { type: 1, count: 1 }, onRightClick: fn });
    const ev = new MouseEvent('contextmenu', { cancelable: true });
    el.dispatchEvent(ev);
    expect(fn).toHaveBeenCalled();
    expect(ev.defaultPrevented).toBe(true);
  });

  it('listeners detach on disposer.dispose()', () => {
    const d = createDisposer();
    const fn = vi.fn();
    const el = createSlot({
      kind: 'inv',
      data: { type: 1, count: 1 },
      onLeftClick: fn,
      disposer: d,
    });
    el.dispatchEvent(new MouseEvent('click'));
    expect(fn).toHaveBeenCalledTimes(1);
    d.dispose();
    el.dispatchEvent(new MouseEvent('click'));
    expect(fn).toHaveBeenCalledTimes(1); // no further calls
  });
});

describe('refreshSlot', () => {
  it('clears + repopulates an existing element in place', () => {
    const el = createSlot({ kind: 'inv', data: { type: 1, count: 5 } });
    expect(el.querySelector('.inv-slot-count')?.textContent).toBe('5');
    refreshSlot(el, { type: 2, count: 12 });
    expect(el.querySelector('.inv-slot-count')?.textContent).toBe('12');
  });

  it('refresh to null empties the slot', () => {
    const el = createSlot({ kind: 'inv', data: { type: 1, count: 5 } });
    refreshSlot(el, null);
    expect(el.children).toHaveLength(0);
  });
});
