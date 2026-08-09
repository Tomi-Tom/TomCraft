/**
 * Auto-save indicator: shows a small floppy disk icon when saving.
 *
 * @author Tomi-Tom
 */

let indicator: HTMLDivElement | null = null;
let hideTimer: ReturnType<typeof setTimeout> | null = null;

export function initSaveIndicator(): void {
  indicator = document.createElement('div');
  indicator.style.cssText =
    'position:fixed;top:10px;right:10px;z-index:20;pointer-events:none;' +
    'font-size:20px;opacity:0;transition:opacity 0.3s;';
  indicator.textContent = '💾';
  document.body.appendChild(indicator);
}

/** Flash the save indicator briefly. */
export function showSaveIndicator(): void {
  if (!indicator) return;
  indicator.style.opacity = '0.8';
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    if (indicator) indicator.style.opacity = '0';
  }, 1500);
}
