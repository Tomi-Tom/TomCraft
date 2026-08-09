/**
 * @file signUI.ts
 * @description Sign editing overlay resolving a promise with the four typed text lines
 * @author Tomi-Tom
 */

// ─── Sign text input overlay ────────────────────────────────────────────────

const MAX_LINES = 4;
const MAX_CHARS = 15;

let overlay: HTMLDivElement | null = null;
let inputs: HTMLInputElement[] = [];
let resolveCallback: ((lines: string[]) => void) | null = null;

function makePanel(): HTMLDivElement {
  const panel = document.createElement('div');
  panel.style.cssText =
    'background:#3a3a3a;border:2px solid #888;padding:16px;' +
    'display:flex;flex-direction:column;gap:8px;align-items:center;' +
    'font-family:VT323,monospace;color:#fff;';
  const title = document.createElement('div');
  title.textContent = 'Edit Sign';
  title.style.fontSize = '22px';
  panel.appendChild(title);
  return panel;
}

function makeInputs(panel: HTMLDivElement): HTMLInputElement[] {
  const arr: HTMLInputElement[] = [];
  for (let i = 0; i < MAX_LINES; i++) {
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.maxLength = MAX_CHARS;
    inp.placeholder = `Line ${i + 1}`;
    inp.style.cssText =
      'width:200px;padding:4px 6px;font-family:VT323,monospace;' +
      'font-size:18px;background:#222;color:#fff;border:1px solid #666;text-align:center;';
    panel.appendChild(inp);
    arr.push(inp);
  }
  return arr;
}

function createOverlay(): HTMLDivElement {
  const el = document.createElement('div');
  el.id = 'sign-overlay';
  el.style.cssText =
    'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;' +
    'background:rgba(0,0,0,0.6);z-index:200;';
  const panel = makePanel();
  inputs = makeInputs(panel);
  const btn = document.createElement('button');
  btn.textContent = 'OK';
  btn.style.cssText =
    'margin-top:8px;padding:6px 24px;font-family:VT323,monospace;' +
    'font-size:18px;cursor:pointer;background:#555;color:#fff;border:1px solid #888;';
  btn.addEventListener('click', confirmSign);
  panel.appendChild(btn);
  el.appendChild(panel);
  document.body.appendChild(el);
  return el;
}

function confirmSign(): void {
  const lines = inputs.map((inp) => inp.value.slice(0, MAX_CHARS));
  closeSignUI();
  if (resolveCallback) {
    resolveCallback(lines);
    resolveCallback = null;
  }
}

function closeSignUI(): void {
  if (overlay) {
    overlay.remove();
    overlay = null;
  }
  document.exitPointerLock?.();
}

export function openSignUI(): Promise<string[]> {
  return new Promise((resolve) => {
    resolveCallback = resolve;
    overlay = createOverlay();
    inputs[0]?.focus();
  });
}
