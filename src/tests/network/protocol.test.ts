import { describe, it, expect } from 'vitest';
import {
  sanitizeChatText,
  sanitizePlayerName,
  MAX_CHAT_LENGTH,
  MAX_PLAYER_NAME_LENGTH,
} from '../../network/protocol';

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
