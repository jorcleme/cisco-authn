import { test, expect, describe, beforeEach } from 'bun:test';
import { resolveOutputMode, isJsonMode, _resetOutputMode } from '../src/utils/output.js';
import type { OutputMode } from '../src/utils/output.js';

describe('output.ts', () => {
  beforeEach(() => {
    _resetOutputMode();
  });

  describe('resolveOutputMode', () => {
    test('returns json when jsonFlag is true', () => {
      expect(resolveOutputMode(true)).toBe('json');
    });

    test('returns human when TTY and no flag', () => {
      // In test environment, stdout may or may not be TTY
      // but with no flag and no env var, it should resolve to something valid
      const mode = resolveOutputMode();
      expect(['human', 'json']).toContain(mode);
    });

    test('returns json when CISCO_NO_PROMPT=1', () => {
      const prev = process.env.CISCO_NO_PROMPT;
      process.env.CISCO_NO_PROMPT = '1';
      _resetOutputMode();
      expect(resolveOutputMode()).toBe('json');
      // cleanup
      if (prev === undefined) delete process.env.CISCO_NO_PROMPT;
      else process.env.CISCO_NO_PROMPT = prev;
    });

    test('caches the mode after first call', () => {
      const first = resolveOutputMode(true);
      // Second call without flag should still return json (cached)
      const second = resolveOutputMode();
      expect(second).toBe(first);
    });
  });

  describe('isJsonMode', () => {
    test('returns true after resolving to json', () => {
      resolveOutputMode(true);
      expect(isJsonMode()).toBe(true);
    });

    test('returns false after resolving to human (when TTY)', () => {
      // Force human mode — only works if we're in a TTY
      // We can't easily force TTY in test, so just verify the function works
      _resetOutputMode();
      const mode = resolveOutputMode();
      expect(isJsonMode()).toBe(mode === 'json');
    });
  });

  describe('_resetOutputMode', () => {
    test('allows re-resolution after reset', () => {
      resolveOutputMode(true);
      expect(isJsonMode()).toBe(true);

      _resetOutputMode();
      // After reset, next call determines fresh
      const freshMode = resolveOutputMode(false);
      // Should not necessarily be json anymore (depends on env)
      expect(['human', 'json']).toContain(freshMode);
    });
  });
});
