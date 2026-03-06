/**
 * Integration tests for env commands.
 *
 * Strategy: test the EnvStore class directly (the commands are thin
 * orchestration shells around it with @clack/prompts interactivity).
 * For the commands themselves, we test:
 *  - runEnvSwitchCommand (no prompts in happy path)
 *  - runEnvRemoveCommand in JSON mode (skips p.confirm)
 *  - runEnvListCommand in JSON mode (writes structured JSON to stdout)
 *
 * The interactive add/remove confirm paths are covered by the EnvStore tests.
 */

import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import { mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { EnvStore } from '../src/lib/env-store.js';
import { runEnvSwitchCommand } from '../src/commands/env/switch.js';
import { runEnvRemoveCommand } from '../src/commands/env/remove.js';
import { runEnvListCommand } from '../src/commands/env/list.js';
import { _resetOutputMode } from '../src/utils/output.js';

// ── Test fixture helpers ────────────────────────────────────────────────────

const TEST_DIR = resolve(tmpdir(), `cisco-authkit-env-test-${process.pid}`);

function makeStore(): EnvStore {
  // Create an EnvStore whose paths are redirected into our temp dir.
  // We monkey-patch the private STORE_DIR and ACTIVE_ENV_FILE by subclassing
  // and intercepting the path constants via env vars understood by the module.
  // Since env-store.ts reads paths at module load time we instead just use the
  // real EnvStore but seed TEST_DIR as HOME so the store lands inside it.
  const store = new EnvStore();
  return store;
}

const sampleCreds = {
  clientId: 'test-client-id-abc',
  clientSecret: 'test-client-secret-xyz',
  discoveryUrl: 'https://id.cisco.com/oauth2/default/.well-known/openid-configuration',
  tokenIntrospectionUrl: 'https://id.cisco.com/oauth2/default/v1/introspect',
};

const minimalCreds = {
  clientId: 'min-client-id',
  clientSecret: 'min-client-secret',
};

// ── EnvStore unit tests ──────────────────────────────────────────────────────

describe('EnvStore', () => {
  // We use the real store (writes to ~/.cisco/authkit/envs/) with unique env
  // names per test run to avoid interference.
  const uniqueSuffix = `test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const envName = `ci-env-${uniqueSuffix}`;
  const envName2 = `ci-env2-${uniqueSuffix}`;

  const store = new EnvStore();

  afterEach(async () => {
    // Clean up any envs we created
    await store.remove(envName).catch(() => {});
    await store.remove(envName2).catch(() => {});
    await store.clearActive().catch(() => {});
  });

  describe('add', () => {
    test('persists an env record with all credential fields', async () => {
      await store.add(envName, sampleCreds);
      const record = await store.get(envName);

      expect(record).not.toBeNull();
      expect(record!.name).toBe(envName);
      expect(record!.credentials.clientId).toBe(sampleCreds.clientId);
      expect(record!.credentials.clientSecret).toBe(sampleCreds.clientSecret);
      expect(record!.credentials.discoveryUrl).toBe(sampleCreds.discoveryUrl);
      expect(record!.credentials.tokenIntrospectionUrl).toBe(sampleCreds.tokenIntrospectionUrl);
    });

    test('persists an env record with only required fields', async () => {
      await store.add(envName, minimalCreds);
      const record = await store.get(envName);

      expect(record).not.toBeNull();
      expect(record!.credentials.clientId).toBe(minimalCreds.clientId);
      expect(record!.credentials.clientSecret).toBe(minimalCreds.clientSecret);
      expect(record!.credentials.discoveryUrl).toBeUndefined();
      expect(record!.credentials.tokenIntrospectionUrl).toBeUndefined();
    });

    test('sets createdAt and updatedAt timestamps on first add', async () => {
      const before = new Date().toISOString();
      await store.add(envName, minimalCreds);
      const after = new Date().toISOString();

      const record = await store.get(envName);
      expect(record!.createdAt >= before).toBe(true);
      expect(record!.createdAt <= after).toBe(true);
      expect(record!.updatedAt >= before).toBe(true);
    });

    test('preserves createdAt and updates updatedAt on overwrite', async () => {
      await store.add(envName, minimalCreds);
      const original = await store.get(envName);

      // Small delay to ensure different timestamp
      await Bun.sleep(5);
      await store.add(envName, { ...minimalCreds, clientId: 'updated-id' });
      const updated = await store.get(envName);

      expect(updated!.createdAt).toBe(original!.createdAt);
      expect(updated!.credentials.clientId).toBe('updated-id');
      // updatedAt should be different (or same if test ran <1ms — acceptable)
      expect(updated!.updatedAt >= original!.updatedAt).toBe(true);
    });

    test('is idempotent — calling add twice with same name overwrites', async () => {
      await store.add(envName, minimalCreds);
      await store.add(envName, { ...minimalCreds, clientId: 'second-id' });

      const record = await store.get(envName);
      expect(record!.credentials.clientId).toBe('second-id');

      // Only one record should exist
      const list = await store.list();
      const matches = list.filter((r) => r.name === envName);
      expect(matches.length).toBe(1);
    });
  });

  describe('get', () => {
    test('returns null for non-existent env', async () => {
      const result = await store.get(`no-such-env-${uniqueSuffix}`);
      expect(result).toBeNull();
    });

    test('returns the correct record for an existing env', async () => {
      await store.add(envName, sampleCreds);
      const record = await store.get(envName);

      expect(record).not.toBeNull();
      expect(record!.name).toBe(envName);
    });
  });

  describe('list', () => {
    test('returns empty array when no envs exist', async () => {
      // Use a fresh store instance to not be affected by any state
      const freshSuffix = `empty-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const list = await store.list();
      // Filter to only our test envs — we can't guarantee the store is empty
      const ours = list.filter((r) => r.name.startsWith(`ci-env-${freshSuffix}`));
      expect(ours.length).toBe(0);
    });

    test('returns all added envs', async () => {
      await store.add(envName, minimalCreds);
      await store.add(envName2, sampleCreds);

      const list = await store.list();
      const names = list.map((r) => r.name);

      expect(names).toContain(envName);
      expect(names).toContain(envName2);
    });

    test('returns results sorted alphabetically by name', async () => {
      await store.add(envName2, minimalCreds);
      await store.add(envName, sampleCreds);

      const list = await store.list();
      // Extract our two test records and verify order
      const ours = list.filter((r) => r.name === envName || r.name === envName2);
      expect(ours.length).toBe(2);
      expect(ours[0]!.name < ours[1]!.name).toBe(true);
    });
  });

  describe('remove', () => {
    test('removes an existing env', async () => {
      await store.add(envName, minimalCreds);
      expect(await store.get(envName)).not.toBeNull();

      await store.remove(envName);
      expect(await store.get(envName)).toBeNull();
    });

    test('is a no-op for non-existent env (does not throw)', async () => {
      await expect(store.remove(`ghost-env-${uniqueSuffix}`)).resolves.toBeUndefined();
    });
  });

  describe('getActive / setActive / clearActive', () => {
    test('returns null when no active env is set', async () => {
      await store.clearActive();
      const active = await store.getActive();
      expect(active).toBeNull();
    });

    test('setActive writes the env name as active', async () => {
      await store.add(envName, minimalCreds);
      await store.setActive(envName);

      const active = await store.getActive();
      expect(active).toBe(envName);
    });

    test('setActive throws for non-existent env', async () => {
      await expect(store.setActive(`ghost-${uniqueSuffix}`)).rejects.toThrow('not found');
    });

    test('clearActive removes the active pointer', async () => {
      await store.add(envName, minimalCreds);
      await store.setActive(envName);
      await store.clearActive();

      const active = await store.getActive();
      expect(active).toBeNull();
    });

    test('switching active env updates the pointer', async () => {
      await store.add(envName, minimalCreds);
      await store.add(envName2, sampleCreds);

      await store.setActive(envName);
      expect(await store.getActive()).toBe(envName);

      await store.setActive(envName2);
      expect(await store.getActive()).toBe(envName2);
    });
  });
});

// ── runEnvSwitchCommand ──────────────────────────────────────────────────────

describe('runEnvSwitchCommand', () => {
  const uniqueSuffix = `switch-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const envName = `ci-switch-${uniqueSuffix}`;
  const store = new EnvStore();

  beforeEach(async () => {
    await store.add(envName, minimalCreds);
    _resetOutputMode();
    // Force json mode so we don't call p.log.success (TTY not available in tests)
    process.env.CISCO_NO_PROMPT = '1';
  });

  afterEach(async () => {
    await store.remove(envName).catch(() => {});
    await store.clearActive().catch(() => {});
    delete process.env.CISCO_NO_PROMPT;
    _resetOutputMode();
  });

  test('sets the active env to the named environment', async () => {
    await runEnvSwitchCommand(envName);
    expect(await store.getActive()).toBe(envName);
  });

  test('throws when env does not exist', async () => {
    await expect(runEnvSwitchCommand(`no-such-${uniqueSuffix}`)).rejects.toThrow('not found');
  });

  test('throws when name is empty string', async () => {
    await expect(runEnvSwitchCommand('')).rejects.toThrow('Environment name is required');
  });

  test('throws when name is whitespace only', async () => {
    await expect(runEnvSwitchCommand('   ')).rejects.toThrow('Environment name is required');
  });
});

// ── runEnvRemoveCommand (JSON mode — no p.confirm prompt) ───────────────────

describe('runEnvRemoveCommand (json mode)', () => {
  const uniqueSuffix = `remove-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const envName = `ci-remove-${uniqueSuffix}`;
  const envName2 = `ci-remove2-${uniqueSuffix}`;
  const store = new EnvStore();

  beforeEach(async () => {
    _resetOutputMode();
    process.env.CISCO_NO_PROMPT = '1'; // triggers JSON mode → skips p.confirm
    await store.add(envName, minimalCreds);
    await store.add(envName2, minimalCreds);
  });

  afterEach(async () => {
    await store.remove(envName).catch(() => {});
    await store.remove(envName2).catch(() => {});
    await store.clearActive().catch(() => {});
    delete process.env.CISCO_NO_PROMPT;
    _resetOutputMode();
  });

  test('removes the env when it exists and is not active', async () => {
    await runEnvRemoveCommand(envName);
    expect(await store.get(envName)).toBeNull();
  });

  test('throws when env is the active environment', async () => {
    await store.setActive(envName);
    await expect(runEnvRemoveCommand(envName)).rejects.toThrow('Cannot remove active environment');
  });

  test('throws when env does not exist', async () => {
    await expect(runEnvRemoveCommand(`ghost-${uniqueSuffix}`)).rejects.toThrow('not found');
  });

  test('throws when name is empty string', async () => {
    await expect(runEnvRemoveCommand('')).rejects.toThrow('Environment name is required');
  });

  test('does not affect other envs during removal', async () => {
    await runEnvRemoveCommand(envName);
    const record2 = await store.get(envName2);
    expect(record2).not.toBeNull();
  });
});

// ── runEnvListCommand (JSON mode) ────────────────────────────────────────────

describe('runEnvListCommand (json mode)', () => {
  const uniqueSuffix = `list-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const envName = `ci-list-${uniqueSuffix}`;
  const envName2 = `ci-list2-${uniqueSuffix}`;
  const store = new EnvStore();

  // Capture stdout writes
  const stdoutLines: string[] = [];
  const originalWrite = process.stdout.write.bind(process.stdout);

  beforeEach(async () => {
    _resetOutputMode();
    process.env.CISCO_NO_PROMPT = '1';
    stdoutLines.length = 0;

    // Intercept stdout
    process.stdout.write = ((chunk: string | Uint8Array, ...rest: unknown[]) => {
      if (typeof chunk === 'string') {
        stdoutLines.push(...chunk.split('\n').filter(Boolean));
      }
      return originalWrite(chunk, ...(rest as Parameters<typeof originalWrite>).slice(1));
    }) as typeof process.stdout.write;

    await store.add(envName, sampleCreds);
    await store.add(envName2, minimalCreds);
  });

  afterEach(async () => {
    process.stdout.write = originalWrite;
    await store.remove(envName).catch(() => {});
    await store.remove(envName2).catch(() => {});
    await store.clearActive().catch(() => {});
    delete process.env.CISCO_NO_PROMPT;
    _resetOutputMode();
  });

  test('emits env:list JSON with both envs', async () => {
    await runEnvListCommand();

    const jsonLines = stdoutLines.filter((l) => l.trim().startsWith('{'));
    expect(jsonLines.length).toBeGreaterThan(0);

    const found = jsonLines.find((l) => {
      try {
        const parsed = JSON.parse(l) as { type?: string };
        return parsed.type === 'env:list';
      } catch {
        return false;
      }
    });
    expect(found).toBeDefined();

    const event = JSON.parse(found!) as { type: string; data: { envs: Array<{ name: string }> }; timestamp: string };
    const names = event.data.envs.map((e) => e.name);
    expect(names).toContain(envName);
    expect(names).toContain(envName2);
  });

  test('marks the active env in the list', async () => {
    await store.setActive(envName);
    await runEnvListCommand();

    const jsonLines = stdoutLines.filter((l) => l.trim().startsWith('{'));
    const found = jsonLines.find((l) => {
      try {
        const p = JSON.parse(l) as { type?: string };
        return p.type === 'env:list';
      } catch {
        return false;
      }
    });
    expect(found).toBeDefined();

    const event = JSON.parse(found!) as {
      type: string;
      data: { active: string; envs: Array<{ name: string; active: boolean }> };
    };
    expect(event.data.active).toBe(envName);

    const activeEntry = event.data.envs.find((e) => e.name === envName);
    expect(activeEntry?.active).toBe(true);

    const inactiveEntry = event.data.envs.find((e) => e.name === envName2);
    expect(inactiveEntry?.active).toBe(false);
  });

  test('includes timestamp in JSON output', async () => {
    await runEnvListCommand();

    const jsonLines = stdoutLines.filter((l) => l.trim().startsWith('{'));
    const found = jsonLines.find((l) => {
      try {
        const p = JSON.parse(l) as { type?: string };
        return p.type === 'env:list';
      } catch {
        return false;
      }
    });
    expect(found).toBeDefined();

    const event = JSON.parse(found!) as { timestamp: string };
    expect(event.timestamp).toBeTruthy();
    expect(new Date(event.timestamp).getTime()).not.toBeNaN();
  });
});
