/**
 * Multiplayer orchestrator: wires NetworkManager, host/guest systems,
 * and UI together with the Game instance.
 *
 * @author Tomi-Tom
 */

import { NetworkManager, type ConnectionState } from './peerConnection';
import { MsgType, type NetMessage, sanitizeChatText, sanitizePlayerName } from './protocol';
import {
  handleHostMessage,
  applyGuestInputs,
  broadcastPlayerStates,
  broadcastBlockChange,
  handlePeerDisconnect,
  cleanupHostState,
} from './hostSystem';
import {
  handleGuestMessage,
  sendLocalInput,
  interpolateRemotePlayers,
  cleanupGuestState,
} from './guestSystem';
import {
  initMultiplayerUI,
  showMultiplayerScreen,
  hideMultiplayerScreen,
  setOfferSdp,
  setAnswerSdp,
  setStatus,
  showChat,
  addChatMessage,
  toggleChatInput,
} from '../ui/multiplayerUI';
import type { Game } from '../game';
import type { EventBus } from '../core/events/eventBus';

let net: NetworkManager | null = null;
let game: Game | null = null;
let isMultiplayer = false;
let isHost = false;
const playerName = 'Player';
let pendingAcceptPeer: string | null = null;

/** Initialize the multiplayer system. Call once at startup. */
export function initMultiplayer(g: Game, menuShowMain: () => void): void {
  game = g;

  initMultiplayerUI({
    onHost: handleHost,
    onJoin: handleJoin,
    onSendChat: handleSendChat,
    onAcceptAnswer: handleAcceptAnswer,
    onBack: () => {
      hideMultiplayerScreen();
      menuShowMain();
    },
  });

  // Wire chat toggle on T key
  window.addEventListener('keydown', (e) => {
    if (isMultiplayer && e.key === 't' && document.pointerLockElement) {
      e.preventDefault();
      toggleChatInput();
    }
  });
}

/** Show the multiplayer menu. */
export function showMultiplayerMenu(): void {
  showMultiplayerScreen();
}

/** Returns true if currently in a multiplayer session. */
export function isInMultiplayer(): boolean {
  return isMultiplayer;
}

/** Called each game tick for network updates. */
export function updateMultiplayer(dt: number): void {
  if (!isMultiplayer || !net) return;

  if (isHost) {
    applyGuestInputs();
    broadcastPlayerStates(dt, net);
  } else {
    sendLocalInput(dt, net);
    interpolateRemotePlayers(dt);
  }
}

/** Wire block change events for network sync. */
export function wireBlockEvents(bus: EventBus): void {
  bus.on<{ x: number; y: number; z: number; blockType?: number }>('BlockPlaced', (ev) => {
    if (isMultiplayer && isHost && net && ev.blockType !== undefined) {
      broadcastBlockChange(net, ev.x, ev.y, ev.z, ev.blockType);
    }
  });
  bus.on<{ x: number; y: number; z: number }>('BlockBroken', (ev) => {
    if (isMultiplayer && isHost && net) {
      broadcastBlockChange(net, ev.x, ev.y, ev.z, 0);
    }
  });
}

/** Disconnect and cleanup multiplayer. */
export function disconnectMultiplayer(): void {
  if (!net || !game) return;
  if (isHost) {
    cleanupHostState(game.ecs);
  } else {
    cleanupGuestState();
  }
  net.disconnectAll();
  net = null;
  isMultiplayer = false;
  showChat(false);
}

// ── Internal handlers ──

function onNetMessage(msg: NetMessage, peerId: string): void {
  if (!game || !net) return;
  if (isHost) handleHostMessage(msg, peerId, game.ecs, net, game.chunks as unknown as number, '');
  else
    handleGuestMessage(msg, peerId, game.chunks, undefined, (sender, text) =>
      addChatMessage(sender, text),
    );
}

function onNetStateChange(state: ConnectionState, peerId: string): void {
  if (state === 'connected') {
    setStatus(isHost ? 'host' : 'join', `Connecté à ${peerId} !`);
    if (!isHost) net?.sendTo('host', { type: MsgType.JOIN_REQUEST, playerName });
  } else if (state === 'disconnected' || state === 'failed') {
    if (isHost && game && net) handlePeerDisconnect(peerId, game.ecs, net);
    setStatus(isHost ? 'host' : 'join', `Déconnecté de ${peerId}`);
  }
}

function createNetworkManager(): NetworkManager {
  return new NetworkManager({ onMessage: onNetMessage, onStateChange: onNetStateChange });
}

async function handleHost(): Promise<void> {
  net = createNetworkManager();
  isHost = true;
  isMultiplayer = true;

  const peerId = 'guest-' + Math.random().toString(36).slice(2, 6);
  try {
    const offer = await net.hostCreateOffer(peerId);
    setOfferSdp(offer);
    setStatus('host', 'En attente de la réponse...');
    pendingAcceptPeer = peerId;
  } catch (e) {
    setStatus('host', `Erreur: ${e}`);
    pendingAcceptPeer = null;
  }
}

async function handleAcceptAnswer(answer: string): Promise<void> {
  if (!net || !pendingAcceptPeer) return;
  try {
    await net.hostAcceptAnswer(pendingAcceptPeer, answer);
    setStatus('host', 'Connexion en cours...');
    showChat(true);
    pendingAcceptPeer = null;
  } catch (e) {
    setStatus('host', `Erreur: ${e}`);
  }
}

async function handleJoin(offerSdp: string): Promise<void> {
  net = createNetworkManager();
  isHost = false;
  isMultiplayer = true;

  try {
    const answer = await net.guestConnect(offerSdp);
    setAnswerSdp(answer);
    setStatus('join', 'En attente de la connexion...');
    showChat(true);
  } catch (e) {
    setStatus('join', `Erreur: ${e}`);
  }
}

function handleSendChat(text: string): void {
  if (!net) return;
  const cleanText = sanitizeChatText(text);
  if (!cleanText) return;
  const cleanName = sanitizePlayerName(playerName);
  const msg = {
    type: MsgType.CHAT_MESSAGE as const,
    sender: cleanName,
    text: cleanText,
  };
  if (isHost) {
    net.broadcast(msg);
    addChatMessage(cleanName, cleanText);
  } else {
    net.sendTo('host', msg);
    addChatMessage(cleanName, cleanText);
  }
}
