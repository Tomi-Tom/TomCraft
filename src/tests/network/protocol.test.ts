/**
 * @file protocol.test.ts
 * @description Tests chat/name sanitization, input and block-change validation, and encode/decode round-trips
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  sanitizeChatText,
  sanitizePlayerName,
  validatePlayerInput,
  validateBlockChange,
  encodeMessage,
  decodeMessage,
  PROTOCOL_VERSION,
  MAX_CHAT_LENGTH,
  MAX_PLAYER_NAME_LENGTH,
  MAX_MESSAGE_SIZE,
  MsgType,
} from '../../network/protocol';

function inp(overrides: Record<string, unknown> = {}): unknown {
  return {
    type: MsgType.PLAYER_INPUT,
    forward: false,
    backward: false,
    left: false,
    right: false,
    jump: false,
    sprint: false,
    crouch: false,
    attack: false,
    rx: 0,
    ry: 0,
    hotbarSlot: 0,
    ...overrides,
  };
}

function bc(overrides: Record<string, unknown> = {}): unknown {
  return {
    type: MsgType.BLOCK_CHANGE,
    x: 0,
    y: 64,
    z: 0,
    blockType: 1,
    ...overrides,
  };
}

describe('sanitizeChatText', () => {
  it('trims whitespace', () => {
    expect(sanitizeChatText('  hi  ')).toBe('hi');
  });

  it('returns null for empty/whitespace-only input', () => {
    expect(sanitizeChatText('')).toBeNull();
    expect(sanitizeChatText('   ')).toBeNull();
    expect(sanitizeChatText('\n\t')).toBeNull();
  });

  it('truncates at MAX_CHAT_LENGTH', () => {
    const long = 'a'.repeat(MAX_CHAT_LENGTH + 50);
    expect(sanitizeChatText(long)?.length).toBe(MAX_CHAT_LENGTH);
  });

  it('strips ASCII control characters', () => {
    expect(sanitizeChatText('hi\x00\x07\x1fthere')).toBe('hithere');
    expect(sanitizeChatText('a\x7fb')).toBe('ab');
  });

  it('preserves emoji and non-ASCII text', () => {
    expect(sanitizeChatText('café 🎮 测试')).toBe('café 🎮 测试');
  });

  it('rejects non-string input', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(sanitizeChatText(null as any)).toBeNull();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(sanitizeChatText(123 as any)).toBeNull();
  });
});

describe('sanitizePlayerName', () => {
  it('trims and caps at MAX_PLAYER_NAME_LENGTH', () => {
    const long = 'x'.repeat(MAX_PLAYER_NAME_LENGTH + 10);
    expect(sanitizePlayerName(long).length).toBe(MAX_PLAYER_NAME_LENGTH);
  });

  it('falls back to "Player" if empty after sanitize', () => {
    expect(sanitizePlayerName('')).toBe('Player');
    expect(sanitizePlayerName('   ')).toBe('Player');
    expect(sanitizePlayerName('\x00\x01')).toBe('Player');
  });

  it('strips control chars but keeps spaces inside', () => {
    expect(sanitizePlayerName('  Mr Bombadil  ')).toBe('Mr Bombadil');
  });

  it('falls back on non-string input', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(sanitizePlayerName(undefined as any)).toBe('Player');
  });
});

describe('validatePlayerInput', () => {
  it('accepts a well-formed input', () => {
    const out = validatePlayerInput(inp({ jump: true, hotbarSlot: 5 }));
    expect(out).not.toBeNull();
    expect(out?.jump).toBe(true);
    expect(out?.hotbarSlot).toBe(5);
  });

  it('rejects null/undefined/non-object', () => {
    expect(validatePlayerInput(null)).toBeNull();
    expect(validatePlayerInput(undefined)).toBeNull();
    expect(validatePlayerInput(42)).toBeNull();
    expect(validatePlayerInput('hello')).toBeNull();
  });

  it('rejects wrong msg type', () => {
    expect(validatePlayerInput(inp({ type: MsgType.CHAT_MESSAGE }))).toBeNull();
  });

  it('rejects missing or non-boolean direction fields', () => {
    expect(validatePlayerInput(inp({ jump: 'yes' }))).toBeNull();
    expect(validatePlayerInput(inp({ forward: 1 }))).toBeNull();
    const without = inp();
    delete (without as Record<string, unknown>).attack;
    expect(validatePlayerInput(without)).toBeNull();
  });

  it('rejects non-finite rx/ry', () => {
    expect(validatePlayerInput(inp({ rx: NaN }))).toBeNull();
    expect(validatePlayerInput(inp({ ry: Infinity }))).toBeNull();
    expect(validatePlayerInput(inp({ rx: -Infinity }))).toBeNull();
  });

  it('clamps rx into [-π, π] and ry into [-π/2, π/2]', () => {
    const out = validatePlayerInput(inp({ rx: 100, ry: -100 }));
    expect(out?.rx).toBeCloseTo(Math.PI);
    expect(out?.ry).toBeCloseTo(-Math.PI / 2);
  });

  it('rejects hotbarSlot out of [0..8]', () => {
    expect(validatePlayerInput(inp({ hotbarSlot: -1 }))).toBeNull();
    expect(validatePlayerInput(inp({ hotbarSlot: 9 }))).toBeNull();
    expect(validatePlayerInput(inp({ hotbarSlot: 999 }))).toBeNull();
    expect(validatePlayerInput(inp({ hotbarSlot: 1.5 }))).toBeNull();
  });
});

describe('validateBlockChange', () => {
  it('accepts a well-formed change', () => {
    const out = validateBlockChange(bc({ x: 10, y: 70, z: -5, blockType: 7 }));
    expect(out).toEqual({ type: MsgType.BLOCK_CHANGE, x: 10, y: 70, z: -5, blockType: 7 });
  });

  it('rejects non-integer coords', () => {
    expect(validateBlockChange(bc({ x: 1.5 }))).toBeNull();
    expect(validateBlockChange(bc({ y: 'abc' }))).toBeNull();
  });

  it('rejects coords outside world bounds', () => {
    expect(validateBlockChange(bc({ x: 50_000_000 }))).toBeNull();
    expect(validateBlockChange(bc({ z: -50_000_000 }))).toBeNull();
  });

  it('rejects y outside vertical range', () => {
    expect(validateBlockChange(bc({ y: -1 }))).toBeNull();
    expect(validateBlockChange(bc({ y: 5000 }))).toBeNull();
  });

  it('rejects unknown blockType (negative or huge)', () => {
    expect(validateBlockChange(bc({ blockType: -1 }))).toBeNull();
    expect(validateBlockChange(bc({ blockType: 999 }))).toBeNull();
    expect(validateBlockChange(bc({ blockType: 'stone' }))).toBeNull();
  });

  it('rejects wrong msg type', () => {
    expect(validateBlockChange(bc({ type: MsgType.PLAYER_INPUT }))).toBeNull();
  });
});

describe('encode/decode round-trip', () => {
  it('round-trips a PLAYER_INPUT through the wire envelope', () => {
    const msg = inp({ jump: true, hotbarSlot: 3 });
    const wire = encodeMessage(msg as never);
    expect(wire).not.toBeNull();
    const decoded = decodeMessage(wire as string);
    expect(decoded).toEqual(msg);
  });

  it('encodes with the current PROTOCOL_VERSION', () => {
    const wire = encodeMessage(bc({}) as never);
    const parsed = JSON.parse(wire as string);
    expect(parsed.v).toBe(PROTOCOL_VERSION);
  });

  it('decode rejects payloads with mismatched version', () => {
    const stale = JSON.stringify({ v: PROTOCOL_VERSION + 1, m: bc({}) });
    expect(decodeMessage(stale)).toBeNull();
  });

  it('decode rejects payloads larger than MAX_MESSAGE_SIZE', () => {
    const huge = 'x'.repeat(MAX_MESSAGE_SIZE + 10);
    expect(decodeMessage(huge)).toBeNull();
  });

  it('encode returns null when serialized payload exceeds MAX_MESSAGE_SIZE', () => {
    // Build an oversized chat blob that JSON.stringify will balloon past the cap.
    const big = {
      type: MsgType.CHAT_MESSAGE,
      sender: 'a',
      text: 'x'.repeat(MAX_MESSAGE_SIZE),
    };
    expect(encodeMessage(big as never)).toBeNull();
  });

  it('decode rejects parse errors and missing inner message', () => {
    expect(decodeMessage('not json')).toBeNull();
    expect(decodeMessage(JSON.stringify({ v: PROTOCOL_VERSION }))).toBeNull();
    expect(decodeMessage(JSON.stringify({ m: bc({}) }))).toBeNull();
  });
});
