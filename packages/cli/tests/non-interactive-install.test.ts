import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createActor, fromPromise } from 'xstate';
import { buildConfigFromFlags, canSkipPrompts, resolveRetryMode, validatePrefillFlags } from '../src/commands/install.js';
import { installMachine } from '../src/machine/install-machine.js';
import type { DetectOutput, ScaffoldOutput, ValidateOutput } from '../src/machine/install-machine.types.js';
import type { AuthConfig, ProjectInfo } from '../src/types.js';
import { _resetOutputMode } from '../src/utils/output.js';

function makePrefilledConfig(): AuthConfig {
  return {
    audience: 'workforce',
    provider: 'duo',
    appType: 'web-app',
    authFlow: 'auth-code-server',
    framework: 'nextjs',
    duoEnvironment: 'non-prod',
    credentials: {
      clientId: 'test-id',
      clientSecret: 'test-secret',
      discoveryUrl: 'https://id.cisco.com/oauth2/default/.well-known/openid-configuration',
    },
  };
}

function makeProjectInfo(): ProjectInfo {
  return {
    framework: 'nextjs',
    srcDir: 'src',
    packageManager: 'bun',
  };
}

function makeActor(prefilledConfig?: AuthConfig, prefilledProjectInfo?: ProjectInfo) {
  const machine = installMachine.provide({
    actors: {
      detectFramework: fromPromise<DetectOutput, { cwd: string }>(
        ({ input: _input }) =>
          Promise.resolve<DetectOutput>({
            framework: 'nextjs',
            method: 'config-file',
            confidence: 'certain',
          }),
      ),
      runScaffold: fromPromise<ScaffoldOutput, { config: AuthConfig; projectInfo: ProjectInfo; cwd: string }>(
        ({ input: _input }) => Promise.resolve<ScaffoldOutput>({ filesWritten: 5 }),
      ),
      runValidation: fromPromise<ValidateOutput, { cwd: string; framework: AuthConfig['framework'] }>(
        ({ input: _input }) => Promise.resolve<ValidateOutput>({ warnings: [] }),
      ),
    },
  });

  return createActor(machine, {
    input: {
      cwd: '/tmp/test',
      prefilledConfig,
      prefilledProjectInfo,
    },
  });
}

describe('non-interactive install helpers', () => {
  let tempDir = '';

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'authkit-non-interactive-'));
    _resetOutputMode();
    delete process.env.CISCO_NO_PROMPT;
  });

  afterEach(() => {
    if (tempDir && existsSync(tempDir)) {
      rmSync(tempDir, { recursive: true, force: true });
    }
    delete process.env.CISCO_NO_PROMPT;
    _resetOutputMode();
  });

  test('canSkipPrompts returns true when required flags are provided', () => {
    expect(
      canSkipPrompts({
        framework: 'nextjs',
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
      }),
    ).toBe(true);
  });

  test('canSkipPrompts returns false when any required flag is missing', () => {
    expect(
      canSkipPrompts({
        framework: 'nextjs',
        audience: 'workforce',
        appType: 'web-app',
      }),
    ).toBe(false);

    expect(
      canSkipPrompts({
        provider: 'duo',
        audience: 'workforce',
        appType: 'web-app',
      }),
    ).toBe(false);
  });

  test('validatePrefillFlags returns missing required fields when incomplete', () => {
    const result = validatePrefillFlags({
      framework: 'nextjs',
      audience: 'workforce',
    });

    expect(result.isComplete).toBe(false);
    expect(result.missing).toStrictEqual(['provider', 'appType']);
  });

  test('validatePrefillFlags marks config complete when all required fields exist', () => {
    const result = validatePrefillFlags({
      framework: 'nextjs',
      audience: 'workforce',
      provider: 'duo',
      appType: 'web-app',
    });

    expect(result.isComplete).toBe(true);
    expect(result.missing).toStrictEqual([]);
  });

  test('resolveRetryMode returns auto when --yes is enabled', () => {
    expect(resolveRetryMode({ yes: true })).toBe('auto');
  });

  test('resolveRetryMode returns auto in JSON mode without --yes', () => {
    process.env.CISCO_NO_PROMPT = '1';
    _resetOutputMode();

    expect(resolveRetryMode({ yes: false })).toBe('auto');
  });

  test('resolveRetryMode returns prompt in interactive mode without --yes', () => {
    _resetOutputMode('human');
    expect(resolveRetryMode({ yes: false })).toBe('prompt');
  });

  test('buildConfigFromFlags derives auth flow and detects project info', () => {
    writeFileSync(join(tempDir, 'bun.lockb'), '');
    mkdirSync(join(tempDir, 'src', 'app'), { recursive: true });

    const { config, projectInfo } = buildConfigFromFlags(
      {
        framework: 'nextjs',
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        duoEnvironment: 'non-prod',
        clientId: 'flag-client-id',
        clientSecret: 'flag-client-secret',
        discoveryUrl: 'https://id.cisco.com/oauth2/default/.well-known/openid-configuration',
      },
      tempDir,
    );

    expect(config.authFlow).toBe('auth-code-server');
    expect(config.framework).toBe('nextjs');
    expect(config.credentials?.clientId).toBe('flag-client-id');
    expect(config.credentials?.clientSecret).toBe('flag-client-secret');
    expect(config.credentials?.discoveryUrl).toContain('.well-known/openid-configuration');

    expect(projectInfo.framework).toBe('nextjs');
    expect(projectInfo.srcDir).toBe('src');
    expect(projectInfo.packageManager).toBe('bun');
  });

  test('buildConfigFromFlags omits credentials when no credential flags are provided', () => {
    const { config } = buildConfigFromFlags(
      {
        framework: 'react-spa',
        audience: 'non-workforce',
        provider: 'non-workforce',
        appType: 'spa',
      },
      tempDir,
    );

    expect(config.authFlow).toBe('auth-code-pkce');
    expect(config.credentials).toBeUndefined();
  });

  test('model flag does not affect prompt-skipping validation', () => {
    const result = validatePrefillFlags({
      framework: 'nextjs',
      audience: 'workforce',
      provider: 'duo',
      appType: 'web-app',
      model: 'gpt-5.3-codex',
    });

    expect(result.isComplete).toBe(true);
    expect(result.missing).toStrictEqual([]);
    expect(
      canSkipPrompts({
        framework: 'nextjs',
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        model: 'gpt-5.3-codex',
      }),
    ).toBe(true);
  });
});

describe('non-interactive install machine flow', () => {
  test('skips prompting when config is prefilled', async () => {
    const states: string[] = [];
    const actor = makeActor(makePrefilledConfig(), makeProjectInfo());

    await new Promise<void>((resolve) => {
      actor.subscribe((snapshot) => {
        const state = String(snapshot.value);
        if (!states.includes(state)) states.push(state);
        if (state === 'done' || state === 'error' || state === 'cancelled') resolve();
      });
      actor.start();
    });

    expect(states).toContain('detecting');
    expect(states).not.toContain('prompting');
    expect(states).toContain('scaffolding');
    expect(states).toContain('done');
  });

  test('goes through prompting when no prefilled config is provided', async () => {
    const states: string[] = [];
    const actor = makeActor(undefined, undefined);

    await new Promise<void>((resolve) => {
      actor.subscribe((snapshot) => {
        const state = String(snapshot.value);
        if (!states.includes(state)) states.push(state);
        if (state === 'prompting') {
          actor.send({ type: 'CANCEL' });
        }
        if (state === 'cancelled') resolve();
      });
      actor.start();
    });

    expect(states).toContain('prompting');
  });

  test('uses prefilled config and project info in context during scaffolding path', async () => {
    const config = makePrefilledConfig();
    const projectInfo = makeProjectInfo();
    const actor = makeActor(config, projectInfo);

    await new Promise<void>((resolve) => {
      actor.subscribe((snapshot) => {
        if (String(snapshot.value) === 'done') {
          expect(snapshot.context.config).toEqual(config);
          expect(snapshot.context.projectInfo).toEqual(projectInfo);
          resolve();
        }
      });
      actor.start();
    });
  });
});
