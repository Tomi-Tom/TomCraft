/** Network protocol: message types and binary serialization for P2P multiplayer.
 *
 * @author Tomi-Tom
 */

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

/**
 * Wire protocol version. Bumped only on incompatible changes (field rename,
 * MsgType reassignment). Additive changes (new MsgType, new optional field)
 * stay on the same version.
 */
export const PROTOCOL_VERSION = 1;

/** Hard cap on a single DataChannel message payload, in bytes. Larger
 *  messages are dropped on send and on receive. Protects both sides against
 *  pathological growth (e.g. a chat blob, a malformed BLOCK_CHANGE batch). */
export const MAX_MESSAGE_SIZE = 4096;

interface WireEnvelope {
  v: number;
  m: NetMessage;
}

/** Encode a message into a versioned envelope JSON string. Returns null if
 *  the encoded payload would exceed MAX_MESSAGE_SIZE (caller should drop). */
export function encodeMessage(msg: NetMessage): string | null {
  const env: WireEnvelope = { v: PROTOCOL_VERSION, m: msg };
  const s = JSON.stringify(env);
  if (s.length > MAX_MESSAGE_SIZE) {
    console.warn('[protocol] dropped outgoing message exceeding MAX_MESSAGE_SIZE');
    return null;
  }
  return s;
}

/** Decode a received DataChannel message. Rejects on:
 *   - parse error
 *   - missing/wrong version (incompatible peer)
 *   - oversize payload
 *   - missing inner message */
export function decodeMessage(data: string): NetMessage | null {
  if (typeof data !== 'string' || data.length > MAX_MESSAGE_SIZE) return null;
  try {
    const parsed = JSON.parse(data) as Partial<WireEnvelope>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.v !== PROTOCOL_VERSION) return null;
    if (!parsed.m || typeof parsed.m !== 'object') return null;
    return parsed.m;
  } catch {
    return null;
  }
}

// ── Sanitization ─────────────────────────────────────────────────
// These helpers exist because (a) chat is rebroadcast by the host with
// no validation, so an oversize/malformed message from a guest would
// hit every peer; (b) even though the current UI uses textContent, a
// future refactor may not — defense in depth.

export const MAX_CHAT_LENGTH = 256;
export const MAX_PLAYER_NAME_LENGTH = 32;

// eslint-disable-next-line no-control-regex -- intentional: stripping ASCII control chars
const CONTROL_CHARS = /[\x00-\x1f\x7f]/g;

/** Trim, strip control chars, cap length. Returns null if empty after sanitization. */
export function sanitizeChatText(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(CONTROL_CHARS, '');
  if (trimmed.length === 0) return null;
  return trimmed.slice(0, MAX_CHAT_LENGTH);
}

/** Trim, strip control chars, cap length. Falls back to 'Player' if invalid. */
export function sanitizePlayerName(raw: string): string {
  if (typeof raw !== 'string') return 'Player';
  return raw.trim().replace(CONTROL_CHARS, '').slice(0, MAX_PLAYER_NAME_LENGTH) || 'Player';
}

// ── Validators ───────────────────────────────────────────────────
// The host trusts nothing from peers. Every incoming message goes
// through validateXxx before being applied; invalid payloads return
// null and the caller drops them (with a warn log).

const WORLD_BOUND = 30_000_000; // Minecraft far-lands threshold; comfortably wider than any real world
const HOTBAR_SLOTS = 9;
const MAX_BLOCK_TYPE = 256; // generous upper bound; BlockType enum has ~220 entries

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Validate and normalize a PlayerInput. Returns null if any field is
 * missing, wrong type, or wildly out of range. Rotations are clamped
 * into legal ranges rather than rejected.
 */
export function validatePlayerInput(raw: unknown): PlayerInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  if (m.type !== MsgType.PLAYER_INPUT) return null;
  const boolFields = [
    'forward',
    'backward',
    'left',
    'right',
    'jump',
    'sprint',
    'crouch',
    'attack',
  ] as const;
  for (const k of boolFields) {
    if (typeof m[k] !== 'boolean') return null;
  }
  if (!isFiniteNumber(m.rx) || !isFiniteNumber(m.ry)) return null;
  if (!Number.isInteger(m.hotbarSlot)) return null;
  const slot = m.hotbarSlot as number;
  if (slot < 0 || slot >= HOTBAR_SLOTS) return null;
  return {
    type: MsgType.PLAYER_INPUT,
    forward: m.forward as boolean,
    backward: m.backward as boolean,
    left: m.left as boolean,
    right: m.right as boolean,
    jump: m.jump as boolean,
    sprint: m.sprint as boolean,
    crouch: m.crouch as boolean,
    attack: m.attack as boolean,
    rx: clamp(m.rx as number, -Math.PI, Math.PI),
    ry: clamp(m.ry as number, -Math.PI / 2, Math.PI / 2),
    hotbarSlot: slot,
  };
}

/**
 * Validate a BlockChange. Coordinates must be finite integers within the
 * world bounds; blockType must be a non-negative integer below MAX_BLOCK_TYPE.
 */
export function validateBlockChange(raw: unknown): BlockChange | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  if (m.type !== MsgType.BLOCK_CHANGE) return null;
  if (!Number.isInteger(m.x) || !Number.isInteger(m.y) || !Number.isInteger(m.z)) return null;
  const x = m.x as number;
  const y = m.y as number;
  const z = m.z as number;
  if (Math.abs(x) > WORLD_BOUND || Math.abs(z) > WORLD_BOUND) return null;
  if (y < 0 || y > 4096) return null; // generous vertical range
  if (!Number.isInteger(m.blockType)) return null;
  const bt = m.blockType as number;
  if (bt < 0 || bt > MAX_BLOCK_TYPE) return null;
  return { type: MsgType.BLOCK_CHANGE, x, y, z, blockType: bt };
}
