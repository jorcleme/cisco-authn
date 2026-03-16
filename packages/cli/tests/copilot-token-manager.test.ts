import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

let fakeHome = '';
const originalHome = process.env.HOME;

async function importTokenManager() {
  return import(`../src/auth/copilot-token-manager.js?ts=${Date.now()}-${Math.random()}`);
}

beforeEach(() => {
  fakeHome = mkdtempSync(join(tmpdir(), 'copilot-cache-test-'));
  process.env.HOME = fakeHome;
});

afterEach(() => {
  process.env.HOME = originalHome;
  if (fakeHome && existsSync(fakeHome)) {
    rmSync(fakeHome, { recursive: true, force: true });
  }
});

describe('copilot-token-manager', () => {
  test('saveCopilotToken writes cache with restrictive permissions', async () => {
    const mod = await importTokenManager();

    mod.saveCopilotToken('github-token', 'copilot-token', Math.floor(Date.now() / 1000) + 3600);

    const cacheDir = join(fakeHome, '.cisco-authn');
    const cacheFile = join(cacheDir, 'copilot-token.json');

    expect(existsSync(cacheDir)).toBe(true);
    expect(existsSync(cacheFile)).toBe(true);
    expect(readFileSync(cacheFile, 'utf8')).toContain('github-token');
    expect(statSync(cacheFile).mode & 0o777).toBe(0o600);
  });

  test('getCopilotToken refreshes expired cache and returns new token', async () => {
    const cacheDir = join(fakeHome, '.cisco-authn');
    mkdirSync(cacheDir, { recursive: true });
    chmodSync(cacheDir, 0o700);
    const cacheFile = join(cacheDir, 'copilot-token.json');
    writeFileSync(
      cacheFile,
      JSON.stringify({
        githubToken: 'github-token',
        copilotToken: 'expired-token',
        expiresAt: Math.floor(Date.now() / 1000) - 60,
      }),
      'utf8',
    );
    chmodSync(cacheFile, 0o600);

    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock(async (input: string | URL) => {
      if (String(input) === 'https://api.github.com/copilot_internal/v2/token') {
        return new Response(JSON.stringify({ token: 'fresh-token', expires_at: Math.floor(Date.now() / 1000) + 3600 }), { status: 200 });
      }
      return new Response('{}', { status: 500 });
    }) as typeof fetch;

    try {
      const mod = await importTokenManager();
      await expect(mod.getCopilotToken()).resolves.toBe('fresh-token');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
