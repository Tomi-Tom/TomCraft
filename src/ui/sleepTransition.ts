/**
 * @file sleepTransition.ts
 * @description Fade-to-black overlay running a callback at full opacity, then fading back in
 * @author Tomi-Tom
 */

const overlay = document.createElement('div');
overlay.id = 'sleep-overlay';
overlay.style.cssText =
  'position:fixed;top:0;left:0;width:100%;height:100%;' +
  'background:#000;pointer-events:none;z-index:20;opacity:0;' +
  'transition:opacity 0.5s ease-in-out;';
document.body.appendChild(overlay);

/** Fade screen to black, run callback, then fade back in. */
export function triggerSleepTransition(cb: () => void): void {
  overlay.style.opacity = '1';
  const onFadedIn = (): void => {
    overlay.removeEventListener('transitionend', onFadedIn);
    cb();
    requestAnimationFrame(() => {
      overlay.style.opacity = '0';
    });
  };
  overlay.addEventListener('transitionend', onFadedIn);
}
