/**
 * Multiplayer UI: host/join screens, SDP copy-paste, lobby, and in-game chat.
 */

export interface MultiplayerCallbacks {
  onHost: () => void;
  onJoin: (offerSdp: string) => void;
  onSendChat: (text: string) => void;
  onBack: () => void;
}

let container: HTMLDivElement | null = null;
let chatContainer: HTMLDivElement | null = null;
let callbacks: MultiplayerCallbacks | null = null;

function el(id: string): HTMLElement | null {
  return document.getElementById(id);
}

/** Initialize multiplayer UI elements (called once). */
export function initMultiplayerUI(cb: MultiplayerCallbacks): void {
  callbacks = cb;
  createScreens();
  createChatOverlay();
}

function buildScreenHTML(): string {
  const taStyle =
    'width:100%;background:#1a1a2e;color:#eee;border:1px solid #333;padding:8px;font-size:11px;resize:none;';
  return `<div class="sp-card" style="max-width:500px;margin:auto;margin-top:15vh;">
    <h2 class="sp-card-title">MULTIJOUEUR</h2>
    <div style="display:flex;flex-direction:column;gap:12px;padding:20px;">
      <button id="btn-mp-host" class="sp-btn sp-btn-primary sp-btn-wide">HEBERGER</button>
      <button id="btn-mp-join" class="sp-btn sp-btn-primary sp-btn-wide">REJOINDRE</button>
      <button id="btn-mp-back" class="sp-btn sp-btn-secondary sp-btn-wide">RETOUR</button>
    </div>
    <div id="mp-host-panel" class="hidden" style="padding:20px;">
      <p style="color:#aaa;margin-bottom:8px;">Partagez ce code avec votre ami :</p>
      <textarea id="mp-offer-sdp" readonly rows="4" style="${taStyle}"></textarea>
      <button id="btn-mp-copy-offer" class="sp-btn sp-btn-secondary" style="margin-top:8px;">Copier</button>
      <p style="color:#aaa;margin-top:12px;">Collez la reponse de votre ami :</p>
      <textarea id="mp-answer-input" rows="4" placeholder="Collez la reponse ici..." style="${taStyle}"></textarea>
      <button id="btn-mp-accept-answer" class="sp-btn sp-btn-primary" style="margin-top:8px;">Connecter</button>
      <p id="mp-host-status" style="color:#6f6;margin-top:8px;"></p>
    </div>
    <div id="mp-join-panel" class="hidden" style="padding:20px;">
      <p style="color:#aaa;margin-bottom:8px;">Collez le code de l'hote :</p>
      <textarea id="mp-join-offer" rows="4" placeholder="Collez le code ici..." style="${taStyle}"></textarea>
      <button id="btn-mp-connect" class="sp-btn sp-btn-primary" style="margin-top:8px;">Rejoindre</button>
      <p style="color:#aaa;margin-top:12px;">Partagez cette reponse avec l'hote :</p>
      <textarea id="mp-answer-sdp" readonly rows="4" style="${taStyle}"></textarea>
      <button id="btn-mp-copy-answer" class="sp-btn sp-btn-secondary" style="margin-top:8px;">Copier</button>
      <p id="mp-join-status" style="color:#6f6;margin-top:8px;"></p>
    </div>
  </div>`;
}

function wireScreenEvents(): void {
  el('btn-mp-host')?.addEventListener('click', () => {
    el('mp-host-panel')?.classList.remove('hidden');
    el('mp-join-panel')?.classList.add('hidden');
    callbacks?.onHost();
  });
  el('btn-mp-join')?.addEventListener('click', () => {
    el('mp-join-panel')?.classList.remove('hidden');
    el('mp-host-panel')?.classList.add('hidden');
  });
  el('btn-mp-back')?.addEventListener('click', () => callbacks?.onBack());
  el('btn-mp-copy-offer')?.addEventListener('click', () => {
    navigator.clipboard.writeText((el('mp-offer-sdp') as HTMLTextAreaElement).value);
  });
  el('btn-mp-accept-answer')?.addEventListener('click', () => {
    const v = (el('mp-answer-input') as HTMLTextAreaElement).value.trim();
    if (v)
      (
        (window as unknown as Record<string, unknown>).__mpAcceptAnswer as
          | ((a: string) => void)
          | undefined
      )?.(v);
  });
  el('btn-mp-connect')?.addEventListener('click', () => {
    const v = (el('mp-join-offer') as HTMLTextAreaElement).value.trim();
    if (v) callbacks?.onJoin(v);
  });
  el('btn-mp-copy-answer')?.addEventListener('click', () => {
    navigator.clipboard.writeText((el('mp-answer-sdp') as HTMLTextAreaElement).value);
  });
}

function createScreens(): void {
  container = document.createElement('div');
  container.id = 'screen-multiplayer';
  container.className = 'overlay sp-screen hidden';
  container.innerHTML = buildScreenHTML();
  document.body.appendChild(container);
  wireScreenEvents();
}

function createChatOverlay(): void {
  chatContainer = document.createElement('div');
  chatContainer.id = 'mp-chat';
  chatContainer.className = 'hidden';
  chatContainer.style.cssText =
    'position:fixed;bottom:60px;left:10px;width:350px;max-height:200px;' +
    'overflow-y:auto;pointer-events:none;z-index:10;';
  chatContainer.innerHTML = `
    <div id="mp-chat-log" style="display:flex;flex-direction:column;gap:2px;"></div>
    <input id="mp-chat-input" class="hidden" type="text" placeholder="Envoyer un message..."
      style="width:100%;background:rgba(0,0,0,0.7);color:#eee;border:1px solid #555;padding:6px 10px;
      font-family:monospace;font-size:13px;pointer-events:auto;margin-top:4px;" />
  `;
  document.body.appendChild(chatContainer);

  const input = el('mp-chat-input') as HTMLInputElement;
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && input.value.trim()) {
      callbacks?.onSendChat(input.value.trim());
      input.value = '';
      input.classList.add('hidden');
      input.blur();
    } else if (e.key === 'Escape') {
      input.value = '';
      input.classList.add('hidden');
      input.blur();
    }
    e.stopPropagation();
  });
}

/** Show the multiplayer menu screen. */
export function showMultiplayerScreen(): void {
  container?.classList.remove('hidden');
  el('mp-host-panel')?.classList.add('hidden');
  el('mp-join-panel')?.classList.add('hidden');
}

/** Hide the multiplayer menu screen. */
export function hideMultiplayerScreen(): void {
  container?.classList.add('hidden');
}

/** Set the host's offer SDP for display. */
export function setOfferSdp(sdp: string): void {
  const ta = el('mp-offer-sdp') as HTMLTextAreaElement;
  if (ta) ta.value = sdp;
}

/** Set the guest's answer SDP for display. */
export function setAnswerSdp(sdp: string): void {
  const ta = el('mp-answer-sdp') as HTMLTextAreaElement;
  if (ta) ta.value = sdp;
}

/** Update status text on host or join panel. */
export function setStatus(panel: 'host' | 'join', text: string): void {
  const id = panel === 'host' ? 'mp-host-status' : 'mp-join-status';
  const e = el(id);
  if (e) e.textContent = text;
}

/** Show/hide the chat overlay. */
export function showChat(visible: boolean): void {
  chatContainer?.classList.toggle('hidden', !visible);
}

/** Add a chat message to the log. */
export function addChatMessage(sender: string, text: string): void {
  const log = el('mp-chat-log');
  if (!log) return;
  const line = document.createElement('div');
  line.style.cssText =
    'background:rgba(0,0,0,0.6);color:#eee;padding:2px 6px;font-family:monospace;font-size:12px;border-radius:3px;';
  line.textContent = `<${sender}> ${text}`;
  log.appendChild(line);
  log.scrollTop = log.scrollHeight;

  // Fade out old messages
  setTimeout(() => {
    line.style.opacity = '0.3';
  }, 8000);
}

/** Toggle chat input visibility (called on Enter key). */
export function toggleChatInput(): void {
  const input = el('mp-chat-input') as HTMLInputElement;
  if (!input) return;
  if (input.classList.contains('hidden')) {
    input.classList.remove('hidden');
    input.focus();
  } else {
    input.classList.add('hidden');
    input.blur();
  }
}
