/** Network protocol: message types and binary serialization for P2P multiplayer. */

export const enum MsgType {
  // Connection
  JOIN_REQUEST = 1,
  JOIN_ACCEPT = 2,
  JOIN_REJECT = 3,
  PLAYER_LEFT = 4,

  // Game state
  PLAYER_INPUT = 10,
  PLAYER_STATE = 11,
  BLOCK_CHANGE = 12,
  ENTITY_SYNC = 13,
  WORLD_INFO = 14,

  // Chat
  CHAT_MESSAGE = 20,
}

export interface JoinRequest {
  type: MsgType.JOIN_REQUEST;
  playerName: string;
}

export interface JoinAccept {
  type: MsgType.JOIN_ACCEPT;
  playerId: number;
  seed: number;
  worldId: string;
  hostX: number;
  hostY: number;
  hostZ: number;
}

export interface JoinReject {
  type: MsgType.JOIN_REJECT;
  reason: string;
}

export interface PlayerLeft {
  type: MsgType.PLAYER_LEFT;
  playerId: number;
}

export interface PlayerInput {
  type: MsgType.PLAYER_INPUT;
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  jump: boolean;
  sprint: boolean;
  crouch: boolean;
  attack: boolean;
  rx: number;
  ry: number;
  hotbarSlot: number;
}

export interface PlayerState {
  type: MsgType.PLAYER_STATE;
  playerId: number;
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  health: number;
}

export interface BlockChange {
  type: MsgType.BLOCK_CHANGE;
  x: number;
  y: number;
  z: number;
  blockType: number;
}

export interface EntitySync {
  type: MsgType.ENTITY_SYNC;
  entities: { id: number; x: number; y: number; z: number; ry: number; type: string }[];
}

export interface WorldInfo {
  type: MsgType.WORLD_INFO;
  seed: number;
  worldId: string;
  dayTime: number;
}

export interface ChatMessage {
  type: MsgType.CHAT_MESSAGE;
  sender: string;
  text: string;
}

export type NetMessage =
  | JoinRequest
  | JoinAccept
  | JoinReject
  | PlayerLeft
  | PlayerInput
  | PlayerState
  | BlockChange
  | EntitySync
  | WorldInfo
  | ChatMessage;

/** Encode a message to JSON string for DataChannel transmission. */
export function encodeMessage(msg: NetMessage): string {
  return JSON.stringify(msg);
}

/** Decode a received DataChannel message. */
export function decodeMessage(data: string): NetMessage | null {
  try {
    return JSON.parse(data) as NetMessage;
  } catch {
    return null;
  }
}
