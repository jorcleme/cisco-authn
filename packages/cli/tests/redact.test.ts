import { test, expect, describe } from 'bun:test';
import { redact, redactObj } from '../src/utils/redact.js';

describe('redact.ts', () => {
  describe('redact', () => {
    test('redacts values with CLIENT_SECRET key', () => {
      expect(redact('my-secret-value', 'CISCO_CLIENT_SECRET')).toBe('***REDACTED***');
    });

    test('redacts values with AUTH_SECRET key', () => {
      expect(redact('another-secret', 'AUTH_SECRET')).toBe('***REDACTED***');
    });

    test('redacts values with CLIENT_SECRET substring in key', () => {
      expect(redact('value', 'MY_CLIENT_SECRET_KEY')).toBe('***REDACTED***');
    });

    test('does not redact non-secret keys', () => {
      expect(redact('my-client-id', 'CISCO_CLIENT_ID')).toBe('my-client-id');
    });

    test('redacts long base64-like strings without a key', () => {
      const longToken = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghij';
      expect(redact(longToken)).toBe('***REDACTED***');
    });

    test('does not redact short strings without a key', () => {
      expect(redact('short')).toBe('short');
    });

    test('does not redact strings with spaces (not token-like)', () => {
      expect(redact('this is a normal long string that has spaces and stuff')).toBe(
        'this is a normal long string that has spaces and stuff',
      );
    });

    test('key matching is case-insensitive', () => {
      expect(redact('value', 'cisco_client_secret')).toBe('***REDACTED***');
    });
  });

  describe('redactObj', () => {
    test('redacts string values with secret keys', () => {
      const obj = {
        CISCO_CLIENT_ID: 'my-id',
        CISCO_CLIENT_SECRET: 'my-secret',
      };
      const result = redactObj(obj);
      expect(result.CISCO_CLIENT_ID).toBe('my-id');
      expect(result.CISCO_CLIENT_SECRET).toBe('***REDACTED***');
    });

    test('deep-redacts nested objects', () => {
      const obj = {
        credentials: {
          CISCO_CLIENT_SECRET: 'nested-secret',
          CISCO_CLIENT_ID: 'nested-id',
        },
      };
      const result = redactObj(obj);
      const nested = result.credentials as Record<string, unknown>;
      expect(nested.CISCO_CLIENT_SECRET).toBe('***REDACTED***');
      expect(nested.CISCO_CLIENT_ID).toBe('nested-id');
    });

    test('preserves non-string values', () => {
      const obj = {
        count: 42,
        enabled: true,
        items: ['a', 'b'],
      };
      const result = redactObj(obj);
      expect(result.count).toBe(42);
      expect(result.enabled).toBe(true);
      expect(result.items).toEqual(['a', 'b']);
    });

    test('returns a new object (no mutation)', () => {
      const obj = { CISCO_CLIENT_SECRET: 'original' };
      const result = redactObj(obj);
      expect(obj.CISCO_CLIENT_SECRET).toBe('original');
      expect(result.CISCO_CLIENT_SECRET).toBe('***REDACTED***');
    });
  });
});
