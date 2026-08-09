/**
 * @file appVersion.ts
 * @description Single source of the displayed app version, injected from package.json at build time
 * @author Tomi-Tom
 */

/** Injected by Vite's `define` from package.json. */
declare const __APP_VERSION__: string;

export const APP_VERSION: string = __APP_VERSION__;

/**
 * Fill every version label in the page.
 *
 * The strings used to be hardcoded in index.html and had drifted into three
 * different numbers; they are now written once, from package.json.
 */
export function renderAppVersion(): void {
  const hud = document.getElementById('version-text');
  if (hud) hud.textContent = `TomCraft Alpha ${APP_VERSION}`;
  for (const el of document.querySelectorAll('.sp-version')) {
    el.textContent = `v${APP_VERSION}`;
  }
}
