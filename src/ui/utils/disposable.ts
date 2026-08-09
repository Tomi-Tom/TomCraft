/**
 * Tiny lifecycle helper used to track DOM listeners, RAF/setInterval handles,
 * and EventBus subscriptions so they can be released in one shot when a UI
 * panel closes or the game shuts down. Replaces ad-hoc `el.removeEventListener`
 * cleanup that was missing across pauseMenu, settingsUI, gameListeners, etc.
 *
 * Usage:
 *
 *   const d = createDisposer();
 *   d.listen(button, 'click', onClick);
 *   d.add(eventBus.on('Foo', handler));     // unsubscribe fn
 *   d.add(() => clearInterval(timer));
 *   // ...later:
 *   d.dispose();                            // releases everything in LIFO order
 *
 * @author Tomi-Tom
 */
export type Disposer = () => void;

export interface Disposable {
  /** Register a teardown function. Ignored if dispose() already ran. */
  add(fn: Disposer): void;
  /** Convenience: addEventListener + automatic removal on dispose. */
  listen(
    el: EventTarget,
    type: string,
    handler: EventListenerOrEventListenerObject,
    opts?: AddEventListenerOptions | boolean,
  ): void;
  /** Run every registered disposer LIFO. Idempotent. Errors are caught + warned. */
  dispose(): void;
  /** True after dispose() has been called. */
  readonly disposed: boolean;
}

export function createDisposer(): Disposable {
  const fns: Disposer[] = [];
  let disposed = false;

  return {
    get disposed() {
      return disposed;
    },
    add(fn) {
      if (disposed) return;
      fns.push(fn);
    },
    listen(el, type, handler, opts) {
      el.addEventListener(type, handler, opts);
      this.add(() => el.removeEventListener(type, handler, opts));
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      while (fns.length) {
        const fn = fns.pop();
        try {
          fn?.();
        } catch (e) {
          console.warn('[disposable] disposer threw:', e);
        }
      }
    },
  };
}
