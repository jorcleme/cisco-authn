import { describe, expect, test } from 'bun:test';
import {
  CiscoAuthError,
  CiscoSessionError,
  SessionManager,
  createOIDCConfig,
  generateCodeChallenge,
  generateCodeVerifier,
  generateState,
} from '../src/index.js';

function makeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.fakesig`;
}

describe('SessionManager', () => {
  test('createSession extracts user from idToken claims', () => {
    const manager = new SessionManager();
    const token = makeJwt({
      sub: 'user-123',
      email: 'dev@cisco.com',
      name: 'Cisco Dev',
      groups: ['eng', 'platform'],
      cisco_cec: 'jdoe',
    });

    const session = manager.createSession({
      accessToken: 'opaque',
      idToken: token,
      expiresAt: Date.now() + 60_000,
    });

    expect(session.user.sub).toBe('user-123');
    expect(session.user.email).toBe('dev@cisco.com');
    expect(session.user.name).toBe('Cisco Dev');
    expect(session.user.groups).toEqual(['eng', 'platform']);
    expect(session.user.ciscoCec).toBe('jdoe');
  });

  test('createSession falls back to accessToken when idToken missing', () => {
    const manager = new SessionManager();
    const accessToken = makeJwt({
      sub: 'fallback',
      email: 'fallback@cisco.com',
      preferred_username: 'fallback-cec',
    });

    const session = manager.createSession({
      accessToken,
      expiresAt: Date.now() + 60_000,
    });

    expect(session.user.sub).toBe('fallback');
    expect(session.user.email).toBe('fallback@cisco.com');
    expect(session.user.ciscoCec).toBe('fallback-cec');
  });

  test('createSession returns minimal empty user when tokens are not parseable', () => {
    const manager = new SessionManager();
    const session = manager.createSession({
      accessToken: 'not-a-jwt',
      idToken: 'also-not-a-jwt',
      expiresAt: Date.now() + 60_000,
    });

    expect(session.user).toEqual({ sub: '', email: '' });
  });

  test('isExpired returns false for far-future expiry', () => {
    const manager = new SessionManager();
    const result = manager.isExpired({
      user: { sub: 's', email: 'e' },
      accessToken: 'a',
      expiresAt: Date.now() + 120_000,
    });

    expect(result).toBe(false);
  });

  test('isExpired returns true for past expiry', () => {
    const manager = new SessionManager();
    const result = manager.isExpired({
      user: { sub: 's', email: 'e' },
      accessToken: 'a',
      expiresAt: Date.now() - 1,
    });

    expect(result).toBe(true);
  });

  test('isExpired returns true inside 30-second skew window', () => {
    const manager = new SessionManager();
    const result = manager.isExpired({
      user: { sub: 's', email: 'e' },
      accessToken: 'a',
      expiresAt: Date.now() + 15_000,
    });

    expect(result).toBe(true);
  });

  test('isValid is inverse of isExpired', () => {
    const manager = new SessionManager();
    const session = {
      user: { sub: 's', email: 'e' },
      accessToken: 'a',
      expiresAt: Date.now() + 90_000,
    };
    expect(manager.isValid(session)).toBe(true);
    expect(manager.isExpired(session)).toBe(false);
  });

  test('refresh throws NO_REFRESH_TOKEN when refresh token missing', () => {
    const manager = new SessionManager();
    expect(
      manager.refresh({
        user: { sub: 's', email: 'e' },
        accessToken: 'a',
        expiresAt: Date.now() + 60_000,
      }),
    ).rejects.toMatchObject({
      name: 'CiscoSessionError',
      code: 'NO_REFRESH_TOKEN',
      retryable: false,
    });
  });

  test('refresh throws REFRESH_NOT_IMPLEMENTED when refresh token exists', () => {
    const manager = new SessionManager();
    expect(
      manager.refresh({
        user: { sub: 's', email: 'e' },
        accessToken: 'a',
        refreshToken: 'r',
        expiresAt: Date.now() + 60_000,
      }),
    ).rejects.toMatchObject({
      name: 'CiscoSessionError',
      code: 'REFRESH_NOT_IMPLEMENTED',
      retryable: false,
    });
  });
});

describe('PKCE utilities', () => {
  test('generateCodeVerifier returns 43-char URL-safe string', () => {
    const verifier = generateCodeVerifier();
    expect(verifier.length).toBe(43);
    expect(verifier).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  test('generateCodeChallenge is deterministic for same verifier', () => {
    const verifier = 'fixed-verifier-for-test';
    const first = generateCodeChallenge(verifier);
    const second = generateCodeChallenge(verifier);
    expect(first).toBe(second);
    expect(first).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  test('generateState returns 22-char URL-safe string', () => {
    const state = generateState();
    expect(state.length).toBe(22);
    expect(state).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  test('generateCodeVerifier produces different values over calls', () => {
    const one = generateCodeVerifier();
    const two = generateCodeVerifier();
    expect(one).not.toBe(two);
  });

  test('generateState produces different values over calls', () => {
    const one = generateState();
    const two = generateState();
    expect(one).not.toBe(two);
  });
});

describe('OIDC config', () => {
  test('createOIDCConfig extracts issuer and applies default scopes', () => {
    const config = createOIDCConfig({
      clientId: 'cid',
      discoveryUrl: 'https://id.cisco.com/oauth2/default/.well-known/openid-configuration',
      redirectUri: 'https://app.example.com/auth/callback',
    });

    expect(config.issuer).toBe('https://id.cisco.com/oauth2/default');
    expect(config.scopes).toEqual(['openid', 'email', 'profile']);
    expect(config.clientId).toBe('cid');
  });

  test('createOIDCConfig preserves provided scopes and optional fields', () => {
    const config = createOIDCConfig({
      clientId: 'cid',
      clientSecret: 'secret',
      discoveryUrl: 'https://issuer.example.com/.well-known/openid-configuration',
      redirectUri: 'https://app.example.com/cb',
      scopes: ['openid', 'profile', 'groups'],
      tokenIntrospectionUrl: 'https://issuer.example.com/introspect',
    });

    expect(config.clientSecret).toBe('secret');
    expect(config.scopes).toEqual(['openid', 'profile', 'groups']);
    expect(config.tokenIntrospectionUrl).toBe('https://issuer.example.com/introspect');
  });
});

describe('error classes', () => {
  test('CiscoAuthError has expected properties', () => {
    const originalError = new Error('root cause');
    const error = new CiscoAuthError('AUTH_FAILURE', 'failed auth', true, originalError);

    expect(error.name).toBe('CiscoAuthError');
    expect(error.code).toBe('AUTH_FAILURE');
    expect(error.message).toBe('failed auth');
    expect(error.retryable).toBe(true);
    expect(error.originalError).toBe(originalError);
  });

  test('CiscoSessionError extends CiscoAuthError with sessionId', () => {
    const error = new CiscoSessionError('SESSION_FAILURE', 'failed session', 'session-123', false);

    expect(error).toBeInstanceOf(CiscoAuthError);
    expect(error.name).toBe('CiscoSessionError');
    expect(error.code).toBe('SESSION_FAILURE');
    expect(error.sessionId).toBe('session-123');
  });
});
