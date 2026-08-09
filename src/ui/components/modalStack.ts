/**
 * ModalStack — Phase 2.9.4.
 *
 * Replaces the ad-hoc loop in pauseMenu.ts that linearly scans
 * [trade, enchant, furnace, chest, craftingTable, inventory] for an
 * open panel. Failure modes that fix:
 *
 *   1. If two panels accidentally end up open at once, only the first
 *      one in the hardcoded order is closed.
 *   2. The "modal precedence" lives in a constant inside pauseMenu —
 *      every new panel needs an edit there.
 *   3. There's no focus restore when a modal closes.
 *
 * The stack is a plain LIFO; `push(modal)` opens it, `pop()` closes
 * the topmost, `closeAll()` drops everything from the top. Each
 * modal's `close()` is wrapped so the stack stays consistent even if
 * the modal closes itself directly.
 *
 * @author Tomi-Tom
 */

export interface Modal {
  readonly name: string;
  isOpen: boolean;
  close(): void;
  /** Optional — called by ModalStack when this modal becomes the new top
   *  (e.g. another modal above was popped). Lets the modal grab focus. */
  onResume?(): void;
}

export class ModalStack {
  private stack: Modal[] = [];
  private previousFocus: HTMLElement | null = null;

  /** True if any modal is currently visible. */
  get isAnyOpen(): boolean {
    return this.stack.length > 0;
  }

  /** Topmost modal, or null if the stack is empty. */
  get top(): Modal | null {
    return this.stack[this.stack.length - 1] ?? null;
  }

  /** Push a modal onto the stack. Idempotent — if it's already on top,
   *  this is a no-op. The previous focus owner is captured for restore. */
  push(modal: Modal): void {
    if (this.top === modal) return;
    if (this.stack.length === 0) {
      this.previousFocus = (document.activeElement as HTMLElement | null) ?? null;
    }
    this.stack.push(modal);
  }

  /** Close the topmost modal (calls modal.close()). If the stack
   *  becomes empty, focus is restored to whatever was active before
   *  the first push. */
  pop(): Modal | null {
    const m = this.stack.pop();
    if (!m) return null;
    if (m.isOpen) m.close();
    if (this.stack.length === 0) {
      this.previousFocus?.focus?.();
      this.previousFocus = null;
    } else {
      // The new topmost gets a chance to refocus.
      this.top?.onResume?.();
    }
    return m;
  }

  /** Close every modal from the top down. Use on world unload / pause
   *  menu opening. */
  closeAll(): void {
    while (this.stack.length > 0) this.pop();
  }

  /** Sync the stack with externally-changed isOpen flags — useful when a
   *  modal closes itself via its own UI (e.g. clicking a close button)
   *  rather than going through pop(). Drops any modal whose isOpen is
   *  false from the top. */
  reconcile(): void {
    while (this.stack.length > 0 && !this.top?.isOpen) {
      this.stack.pop();
    }
    if (this.stack.length === 0 && this.previousFocus) {
      this.previousFocus.focus?.();
      this.previousFocus = null;
    }
  }
}

/** Singleton — most consumers want the global stack. Tests can build
 *  their own ModalStack instances directly. */
export const modalStack = new ModalStack();
