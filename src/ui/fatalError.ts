/**
 * Last-resort error overlay shown when boot() rejects (asset load failure,
 * IndexedDB blocked, WebGL unavailable, etc.). Prevents a silent black
 * screen with only a console error.
 *
 * @author Tomi-Tom
 */
export function showFatalError(err: unknown): void {
  console.error('[fatal]', err);
  const el = document.getElementById('fatal-error');
  if (!el) {
    // No overlay element — fall back to alert so the user at least sees something.
    const msg = err instanceof Error ? err.message : String(err);
    alert(`TomCraft failed to start:\n\n${msg}`);
    return;
  }
  const message = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  const stack = err instanceof Error && err.stack ? err.stack : '';
  el.removeAttribute('hidden');
  el.innerHTML = '';
  const h = document.createElement('h2');
  h.style.margin = '0 0 1rem 0';
  h.textContent = 'Erreur fatale au démarrage';
  const p = document.createElement('pre');
  p.style.cssText = 'white-space:pre-wrap;font-size:0.85em;line-height:1.4;margin:0 0 1.5rem 0;';
  p.textContent = stack ? `${message}\n\n${stack}` : message;
  const btn = document.createElement('button');
  btn.textContent = 'Recharger';
  btn.style.cssText =
    'padding:0.5rem 1.5rem;background:#f44;color:#000;border:0;font-family:monospace;font-weight:bold;cursor:pointer;';
  btn.onclick = (): void => {
    location.reload();
  };
  el.append(h, p, btn);
}
