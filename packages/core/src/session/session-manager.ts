import type { CiscoSession, CiscoUser, TokenSet } from './session-types.js';
import { CiscoSessionError } from '../errors/auth-errors.js';

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function asStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const result = value.filter((item): item is string => typeof item === 'string');
  return result.length > 0 ? result : undefined;
}

function parseJwtClaims(token: string): Record<string, unknown> {
  const parts = token.split('.');
  if (parts.length < 2) {
    throw new Error('Invalid JWT format');
  }
  const payload = parts[1];
  const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const decoded = Buffer.from(padded, 'base64').toString('utf8');
  return JSON.parse(decoded) as Record<string, unknown>;
}

function userFromClaims(claims: Record<string, unknown>): CiscoUser {
  return {
    sub: asString(claims.sub) ?? '',
    email: asString(claims.email) ?? '',
    name: asString(claims.name),
    groups: asStringArray(claims.groups),
    ciscoCec: asString(claims.cisco_cec) ?? asString(claims.preferred_username),
  };
}

export class SessionManager {
  createSession(tokenSet: TokenSet): CiscoSession {
    const user = this.extractUser(tokenSet);
    return {
      user,
      accessToken: tokenSet.accessToken,
      expiresAt: tokenSet.expiresAt,
      refreshToken: tokenSet.refreshToken,
      idToken: tokenSet.idToken,
    };
  }

  isExpired(session: CiscoSession): boolean {
    const bufferMs = 30_000;
    return Date.now() >= session.expiresAt - bufferMs;
  }

  isValid(session: CiscoSession): boolean {
    return !this.isExpired(session);
  }

  async refresh(session: CiscoSession): Promise<CiscoSession> {
    if (!session.refreshToken) {
      throw new CiscoSessionError(
        'NO_REFRESH_TOKEN',
        'Cannot refresh session: no refresh token available',
        undefined,
        false,
      );
    }

    throw new CiscoSessionError(
      'REFRESH_NOT_IMPLEMENTED',
      'Token refresh must be handled by the framework auth adapter (Auth.js or oidc-client-ts). Call the framework refresh API directly.',
      undefined,
        false,
      );
  }

  private extractUser(tokenSet: TokenSet): CiscoUser {
    if (tokenSet.idToken) {
      try {
        return userFromClaims(parseJwtClaims(tokenSet.idToken));
      } catch {
      }
    }

    if (tokenSet.accessToken) {
      try {
        return userFromClaims(parseJwtClaims(tokenSet.accessToken));
      } catch {
        return { sub: '', email: '' };
      }
    }

    return { sub: '', email: '' };
  }
}

export const sessionManager = new SessionManager();
