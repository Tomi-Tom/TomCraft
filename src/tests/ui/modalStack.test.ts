/**
 * Phase 2.9.4 — ModalStack coverage.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ModalStack, type Modal } from '../../ui/components/modalStack';

function makeModal(name: string): Modal & { closeSpy: ReturnType<typeof vi.fn> } {
  const closeSpy = vi.fn();
  return {
    name,
    isOpen: true,
    close: () => {
      closeSpy();
    },
    closeSpy,
  };
}

let stack: ModalStack;
beforeEach(() => {
  document.body.innerHTML = '';
  stack = new ModalStack();
});

describe('ModalStack', () => {
  it('starts empty', () => {
    expect(stack.isAnyOpen).toBe(false);
    expect(stack.top).toBeNull();
  });

  it('push + top + isAnyOpen', () => {
    const inv = makeModal('inv');
    stack.push(inv);
    expect(stack.top).toBe(inv);
    expect(stack.isAnyOpen).toBe(true);
  });

  it('push is idempotent for the topmost modal', () => {
    const inv = makeModal('inv');
    stack.push(inv);
    stack.push(inv);
    stack.push(inv);
    expect(stack.top).toBe(inv);
    // Pop once should empty the stack
    stack.pop();
    expect(stack.isAnyOpen).toBe(false);
  });

  it('pop closes the topmost modal and returns it', () => {
    const a = makeModal('a');
    const b = makeModal('b');
    stack.push(a);
    stack.push(b);
    const popped = stack.pop();
    expect(popped).toBe(b);
    expect(b.closeSpy).toHaveBeenCalled();
    expect(stack.top).toBe(a);
  });

  it('pop on empty stack is a safe null', () => {
    expect(stack.pop()).toBeNull();
  });

  it('closeAll closes every modal LIFO', () => {
    const a = makeModal('a');
    const b = makeModal('b');
    const c = makeModal('c');
    stack.push(a);
    stack.push(b);
    stack.push(c);
    stack.closeAll();
    expect(c.closeSpy).toHaveBeenCalled();
    expect(b.closeSpy).toHaveBeenCalled();
    expect(a.closeSpy).toHaveBeenCalled();
    expect(stack.isAnyOpen).toBe(false);
  });

  it('does not call close() on a modal whose isOpen is already false', () => {
    const a = makeModal('a');
    a.isOpen = false;
    stack.push(a);
    stack.pop();
    expect(a.closeSpy).not.toHaveBeenCalled();
  });

  it('onResume() fires on the new top after a pop reveals it', () => {
    const a = makeModal('a');
    const aResumed = vi.fn();
    a.onResume = aResumed;
    const b = makeModal('b');
    stack.push(a);
    stack.push(b);
    stack.pop();
    expect(aResumed).toHaveBeenCalled();
  });

  it('reconcile drops self-closed modals from the top', () => {
    const a = makeModal('a');
    const b = makeModal('b');
    stack.push(a);
    stack.push(b);
    b.isOpen = false; // simulating self-close
    stack.reconcile();
    expect(stack.top).toBe(a);
  });

  it('reconcile keeps a closed modal that is covered by a still-open one', () => {
    const a = makeModal('a');
    const b = makeModal('b');
    stack.push(a);
    stack.push(b);
    a.isOpen = false; // closed underneath
    stack.reconcile();
    // top is still b (open), so a stays in the stack
    expect(stack.top).toBe(b);
  });

  it('focus restore: previous activeElement is refocused on closeAll', () => {
    const btn = document.createElement('button');
    document.body.appendChild(btn);
    btn.focus();
    expect(document.activeElement).toBe(btn);
    const a = makeModal('a');
    stack.push(a);
    stack.closeAll();
    expect(document.activeElement).toBe(btn);
  });
});
