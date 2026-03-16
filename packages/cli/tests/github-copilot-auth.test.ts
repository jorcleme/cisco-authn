import { describe, expect, mock, test } from 'bun:test';
import {
  CopilotAuthError,
  fetchGitHubLogin,
  isCiscoGitHubLogin,
  runCopilotDeviceAuth
} from '../src/auth/github-copilot-auth.js';

describe('github-copilot-auth', () => {
  test('fetchGitHubLogin returns the authenticated GitHub login', async () => {
    const originalFetch = globalThis.fetch;
    //@ts-expect-error - we are intentionally mocking fetch to return a Cisco login
    globalThis.fetch = mock(async (input: string | URL) => {
      if (String(input) === 'https://api.github.com/user') {
        return new Response(JSON.stringify({ login: 'jordan_cisco' }), {
          status: 200
        });
      }
      return new Response('{}', { status: 500 });
    }) as typeof fetch;

    try {
      await expect(fetchGitHubLogin('github-token')).resolves.toBe(
        'jordan_cisco'
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('isCiscoGitHubLogin accepts *_cisco pattern only', () => {
    expect(isCiscoGitHubLogin('jordan_cisco')).toBe(true);
    expect(isCiscoGitHubLogin('Jordan_Cisco')).toBe(true);
    expect(isCiscoGitHubLogin('jordan')).toBe(false);
    expect(isCiscoGitHubLogin('cisco_jordan')).toBe(false);
  });

  test('runCopilotDeviceAuth rejects non-Cisco GitHub logins', async () => {
    const originalFetch = globalThis.fetch;
    //@ts-expect-error - we are intentionally mocking fetch to return a non-Cisco login
    globalThis.fetch = mock(async (input: string | URL) => {
      const url = String(input);
      if (url === 'https://github.com/login/device/code') {
        return new Response(
          JSON.stringify({
            device_code: 'device-code',
            user_code: 'ABCD-EFGH',
            verification_uri: 'https://github.com/login/device',
            expires_in: 900,
            interval: 0
          }),
          { status: 200 }
        );
      }
      if (url === 'https://github.com/login/oauth/access_token') {
        return new Response(
          JSON.stringify({
            access_token: 'github-token',
            token_type: 'bearer',
            scope: 'read:user'
          }),
          { status: 200 }
        );
      }
      if (url === 'https://api.github.com/user') {
        return new Response(JSON.stringify({ login: 'jordan' }), {
          status: 200
        });
      }
      return new Response('{}', { status: 500 });
    }) as typeof fetch;

    try {
      await expect(
        runCopilotDeviceAuth({
          onDeviceCode: () => {}
        })
      ).rejects.toMatchObject({
        name: 'CopilotAuthError',
        code: 'INVALID_ACCOUNT'
      } satisfies Partial<CopilotAuthError>);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
