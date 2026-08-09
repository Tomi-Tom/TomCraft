/**
 * Host network system: receives inputs from guests, broadcasts state.
 * The host runs the authoritative game simulation.
 *
 * @author Tomi-Tom
 */

import type { EcsWorld } from '../core/ecs/world';
import type { NetworkManager } from './peerConnection';
import {
  MsgType,
  type NetMessage,
  type PlayerInput,
  type PlayerState,
  type BlockChange,
  sanitizeChatText,
  sanitizePlayerName,
  validatePlayerInput,
} from './protocol';
import { transforms } from '../gameplay/components/transform';
import { velocities } from '../gameplay/components/velocity';
import { healths } from '../gameplay/components/health';
import { playerTags } from '../gameplay/components/playerTag';
import { queryEntities } from '../core/ecs/query';
import { spawnPlayerEntity, cleanupPlayerEntity } from '../gameplay/playerEntity';

const BROADCAST_INTERVAL = 0.05; // 50ms = 20 updates/sec
let broadcastTimer = 0;

/** Map peerId → entity ID for remote players on the host. */
const peerEntities = new Map<string, number>();

/** Pending inputs from guests, applied each tick. */
const pendingInputs = new Map<string, PlayerInput>();

/** Last time (performance.now()) we honoured a jump from each peer, used to
 *  rate-limit jump spam to one every 250ms (max ~4/sec). */
const lastJumpAt = new Map<string, number>();
const JUMP_COOLDOWN_MS = 250;

export function getPeerEntity(peerId: string): number | undefined {
  return peerEntities.get(peerId);
}

function handleJoinRequest(
  msg: NetMessage & { playerName?: string },
  peerId: string,
  ecs: EcsWorld,
  net: NetworkManager,
  seed: number,
  worldId: string,
): void {
  const entity = spawnPlayerEntity(ecs, false);
  const pt = playerTags.get(entity);
  if (pt) {
    pt.isRemote = true;
    pt.peerId = peerId;
    pt.displayName = msg.playerName || peerId;
  }
  peerEntities.set(peerId, entity);
  const localPlayer = getLocalPlayer();
  const tf = localPlayer !== null ? transforms.get(localPlayer) : null;
  net.sendTo(peerId, {
    type: MsgType.JOIN_ACCEPT,
    playerId: entity,
    seed,
    worldId,
    hostX: tf?.x ?? 0,
    hostY: tf?.y ?? 50,
    hostZ: tf?.z ?? 0,
  });
  net.broadcast({
    type: MsgType.CHAT_MESSAGE,
    sender: 'Server',
    text: `${msg.playerName || peerId} joined the game`,
  });
}

export function handleHostMessage(
  msg: NetMessage,
  peerId: string,
  ecs: EcsWorld,
  net: NetworkManager,
  seed: number,
  worldId: string,
): void {
  switch (msg.type) {
    case MsgType.JOIN_REQUEST:
      handleJoinRequest(msg, peerId, ecs, net, seed, worldId);
      break;
    case MsgType.PLAYER_INPUT: {
      const validated = validatePlayerInput(msg);
      if (!validated) {
        console.warn(`[host] dropped invalid PLAYER_INPUT from peer ${peerId}`);
        return;
      }
      pendingInputs.set(peerId, validated);
      break;
    }
    case MsgType.CHAT_MESSAGE: {
      const cleanText = sanitizeChatText(msg.text);
      if (!cleanText) return;
      net.broadcast({
        type: MsgType.CHAT_MESSAGE,
        sender: sanitizePlayerName(msg.sender),
        text: cleanText,
      });
      break;
    }
  }
}

/** Apply pending guest inputs to their entities. Called each tick by the host. */
export function applyGuestInputs(): void {
  for (const [peerId, input] of pendingInputs) {
    const entity = peerEntities.get(peerId);
    if (entity === undefined) continue;
    const vel = velocities.get(entity);
    const tf = transforms.get(entity);
    if (!vel || !tf) continue;

    // Apply rotation from guest
    tf.rx = input.rx;
    tf.ry = input.ry;

    // Simple movement based on input (same logic as playerMovement)
    const speed = input.sprint ? 7.0 : 4.3;
    const sinY = Math.sin(tf.ry);
    const cosY = Math.cos(tf.ry);
    let mx = 0,
      mz = 0;
    if (input.forward) {
      mx -= sinY;
      mz -= cosY;
    }
    if (input.backward) {
      mx += sinY;
      mz += cosY;
    }
    if (input.left) {
      mx -= cosY;
      mz += sinY;
    }
    if (input.right) {
      mx += cosY;
      mz -= sinY;
    }
    const len = Math.sqrt(mx * mx + mz * mz);
    if (len > 0.001) {
      vel.dx = (mx / len) * speed;
      vel.dz = (mz / len) * speed;
    } else {
      vel.dx = 0;
      vel.dz = 0;
    }
    if (input.jump) {
      const now = performance.now();
      const last = lastJumpAt.get(peerId) ?? 0;
      if (now - last >= JUMP_COOLDOWN_MS) {
        vel.dy = 6.5;
        lastJumpAt.set(peerId, now);
      }
    }
  }
  pendingInputs.clear();
}

/** Broadcast all player states to guests. Called periodically. */
export function broadcastPlayerStates(dt: number, net: NetworkManager): void {
  broadcastTimer += dt;
  if (broadcastTimer < BROADCAST_INTERVAL) return;
  broadcastTimer = 0;

  const players = queryEntities([transforms, playerTags]);
  for (const e of players) {
    const tf = transforms.get(e);
    const hp = healths.get(e);
    if (!tf) continue;
    const state: PlayerState = {
      type: MsgType.PLAYER_STATE,
      playerId: e,
      x: tf.x,
      y: tf.y,
      z: tf.z,
      rx: tf.rx,
      ry: tf.ry,
      health: hp?.current ?? 20,
    };
    net.broadcast(state);
  }
}

/** Broadcast a block change to all guests. */
export function broadcastBlockChange(
  net: NetworkManager,
  x: number,
  y: number,
  z: number,
  blockType: number,
): void {
  const msg: BlockChange = { type: MsgType.BLOCK_CHANGE, x, y, z, blockType };
  net.broadcast(msg);
}

/** Handle a guest disconnecting. */
export function handlePeerDisconnect(peerId: string, ecs: EcsWorld, net: NetworkManager): void {
  const entity = peerEntities.get(peerId);
  if (entity !== undefined) {
    cleanupPlayerEntity(ecs, entity);
    peerEntities.delete(peerId);
  }
  pendingInputs.delete(peerId);
  lastJumpAt.delete(peerId);
  net.broadcast({
    type: MsgType.PLAYER_LEFT,
    playerId: entity ?? -1,
  });
}

function getLocalPlayer(): number | null {
  const players = queryEntities([transforms, playerTags]);
  for (const e of players) {
    const pt = playerTags.get(e);
    if (pt && !pt.isRemote) return e;
  }
  return null;
}

/** Cleanup all remote players on disconnect. */
export function cleanupHostState(ecs: EcsWorld): void {
  for (const [, entity] of peerEntities) {
    cleanupPlayerEntity(ecs, entity);
  }
  peerEntities.clear();
  pendingInputs.clear();
  lastJumpAt.clear();
  broadcastTimer = 0;
}
