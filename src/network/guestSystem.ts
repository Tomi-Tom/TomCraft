/**
 * Guest network system: sends local input to host, applies state updates.
 * The guest runs rendering and local prediction; the host is authoritative.
 *
 * @author Tomi-Tom
 */

import type { NetworkManager } from './peerConnection';
import type { ChunkManager } from '../world/chunk/chunkManager';
import {
  MsgType,
  type NetMessage,
  type PlayerInput,
  type PlayerState,
  type BlockChange,
} from './protocol';
import { transforms } from '../gameplay/components/transform';
import { healths } from '../gameplay/components/health';
import { playerTags } from '../gameplay/components/playerTag';
import { queryEntities } from '../core/ecs/query';
import { inputState } from '../gameplay/components/inputState';
import { BlockType } from '../world/block/blockType';
import { worldToChunk, worldToLocal } from '../world/chunk/chunkCoord';

const INPUT_SEND_INTERVAL = 0.05; // 50ms
let inputTimer = 0;

/** Local player's entity ID assigned by host. */
let localPlayerId = -1;

/** Remote player states for interpolation. */
interface RemoteState {
  prevX: number;
  prevY: number;
  prevZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetRx: number;
  targetRy: number;
  t: number;
}
const remoteStates = new Map<number, RemoteState>();

export function getLocalPlayerId(): number {
  return localPlayerId;
}

export function handleGuestMessage(
  msg: NetMessage,
  _peerId: string,
  cm: ChunkManager | null,
  onJoinAccepted?: (seed: number, worldId: string) => void,
  onChat?: (sender: string, text: string) => void,
): void {
  switch (msg.type) {
    case MsgType.JOIN_ACCEPT:
      localPlayerId = msg.playerId;
      onJoinAccepted?.(msg.seed, msg.worldId);
      break;

    case MsgType.JOIN_REJECT:
      console.warn('[Guest] Join rejected:', msg.reason);
      break;

    case MsgType.PLAYER_STATE:
      applyPlayerState(msg);
      break;

    case MsgType.BLOCK_CHANGE:
      applyBlockChange(msg, cm);
      break;

    case MsgType.PLAYER_LEFT:
      remoteStates.delete(msg.playerId);
      break;

    case MsgType.CHAT_MESSAGE:
      onChat?.(msg.sender, msg.text);
      break;
  }
}

/** Send local input to the host. Called each tick. */
export function sendLocalInput(dt: number, net: NetworkManager): void {
  inputTimer += dt;
  if (inputTimer < INPUT_SEND_INTERVAL) return;
  inputTimer = 0;

  const localPlayer = getLocalPlayerEntity();
  if (!localPlayer) return;
  const tf = transforms.get(localPlayer);
  if (!tf) return;

  const input: PlayerInput = {
    type: MsgType.PLAYER_INPUT,
    forward: inputState.forward,
    backward: inputState.backward,
    left: inputState.left,
    right: inputState.right,
    jump: inputState.jump,
    sprint: inputState.sprint,
    crouch: inputState.crouch,
    attack: inputState.attack,
    rx: tf.rx,
    ry: tf.ry,
    hotbarSlot: inputState.hotbarSlot,
  };
  net.sendTo('host', input);
}

function applyLocalCorrection(
  entity: number,
  state: PlayerState,
  tf: { x: number; y: number; z: number },
): void {
  const dx = tf.x - state.x,
    dz = tf.z - state.z;
  if (Math.sqrt(dx * dx + dz * dz) > 2.0) {
    tf.x = state.x;
    tf.y = state.y;
    tf.z = state.z;
  }
  const hp = healths.get(entity);
  if (hp) hp.current = state.health;
}

function applyRemoteInterpolation(
  entity: number,
  state: PlayerState,
  tf: { x: number; y: number; z: number },
): void {
  let rs = remoteStates.get(entity);
  if (!rs) {
    rs = {
      prevX: state.x,
      prevY: state.y,
      prevZ: state.z,
      targetX: state.x,
      targetY: state.y,
      targetZ: state.z,
      targetRx: state.rx,
      targetRy: state.ry,
      t: 1,
    };
    remoteStates.set(entity, rs);
  } else {
    rs.prevX = tf.x;
    rs.prevY = tf.y;
    rs.prevZ = tf.z;
    rs.targetX = state.x;
    rs.targetY = state.y;
    rs.targetZ = state.z;
    rs.targetRx = state.rx;
    rs.targetRy = state.ry;
    rs.t = 0;
  }
  const hp = healths.get(entity);
  if (hp) hp.current = state.health;
}

function applyPlayerState(state: PlayerState): void {
  const tf = transforms.get(state.playerId);
  if (!tf) return;
  const pt = playerTags.get(state.playerId);
  if (pt && !pt.isRemote) applyLocalCorrection(state.playerId, state, tf);
  else applyRemoteInterpolation(state.playerId, state, tf);
}

/** Interpolate remote player positions. Called each frame. */
export function interpolateRemotePlayers(dt: number): void {
  const interpSpeed = 1 / INPUT_SEND_INTERVAL; // match send rate
  for (const [entity, rs] of remoteStates) {
    rs.t = Math.min(rs.t + dt * interpSpeed, 1);
    const tf = transforms.get(entity);
    if (!tf) continue;
    tf.x = rs.prevX + (rs.targetX - rs.prevX) * rs.t;
    tf.y = rs.prevY + (rs.targetY - rs.prevY) * rs.t;
    tf.z = rs.prevZ + (rs.targetZ - rs.prevZ) * rs.t;
    tf.rx = rs.targetRx;
    tf.ry = rs.targetRy;
  }
}

/** Apply a block change from the host. */
function applyBlockChange(msg: BlockChange, cm: ChunkManager | null): void {
  if (!cm) return;
  const cx = worldToChunk(msg.x);
  const cz = worldToChunk(msg.z);
  const chunk = cm.get(cx, cz);
  if (!chunk) return;
  const lx = worldToLocal(msg.x);
  const lz = worldToLocal(msg.z);
  chunk.setBlock(lx, msg.y, lz, msg.blockType as BlockType);
  chunk.markDirty();
}

function getLocalPlayerEntity(): number | null {
  const players = queryEntities([transforms, playerTags]);
  for (const e of players) {
    const pt = playerTags.get(e);
    if (pt && !pt.isRemote) return e;
  }
  return null;
}

/** Cleanup guest state on disconnect. */
export function cleanupGuestState(): void {
  localPlayerId = -1;
  remoteStates.clear();
  inputTimer = 0;
}
