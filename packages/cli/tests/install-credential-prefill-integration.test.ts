import { describe, test, expect, beforeEach, afterEach } from 'bun:test';
import { createActor, fromPromise } from 'xstate';
import { EnvStore } from '../src/lib/env-store.js';
import type { EnvCredentials } from '../src/lib/env-store.js';
import { installMachine } from '../src/machine/install-machine.js';
import { mergeCredentials } from '../src/commands/install.js';
import { _resetOutputMode } from '../src/utils/output.js';
import type {
  DetectOutput,
  ScaffoldOutput,
  ValidateOutput
} from '../src/machine/install-machine.types.js';
import type { AuthConfig, ProjectInfo } from '../src/types.js';

const uniqueSuffix = `prefill-integration-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const sampleCreds: EnvCredentials = {
  clientId: 'env-client-id',
  clientSecret: 'env-client-secret',
  discoveryUrl:
    'https://id.cisco.com/oauth2/default/.well-known/openid-configuration',
  tokenIntrospectionUrl: 'https://id.cisco.com/oauth2/default/v1/introspect'
};

const envName = `ci-prefill-env-${uniqueSuffix}`;
const store = new EnvStore();

function makeInstallActor(overrides: {
  detectFramework?: (input: { cwd: string }) => Promise<DetectOutput>;
  runScaffold?: (input: {
    config: AuthConfig;
    projectInfo: ProjectInfo;
    cwd: string;
  }) => Promise<ScaffoldOutput>;
  runValidation?: (input: {
    cwd: string;
    framework: AuthConfig['framework'];
  }) => Promise<ValidateOutput>;
}) {
  const machine = installMachine.provide({
    actors: {
      detectFramework: fromPromise<DetectOutput, { cwd: string }>(
        ({ input }) =>
          overrides.detectFramework?.(input) ??
          Promise.resolve<DetectOutput>({
            framework: 'nextjs',
            method: 'config-file',
            confidence: 'certain'
          })
      ),
      runScaffold: fromPromise<
        ScaffoldOutput,
        { config: AuthConfig; projectInfo: ProjectInfo; cwd: string }
      >(
        ({ input }) =>
          overrides.runScaffold?.(
            input as {
              config: AuthConfig;
              projectInfo: ProjectInfo;
              cwd: string;
            }
          ) ?? Promise.resolve<ScaffoldOutput>({ filesWritten: 1 })
      ),
      runValidation: fromPromise<
        ValidateOutput,
        { cwd: string; framework: AuthConfig['framework'] }
      >(() => Promise.resolve<ValidateOutput>({ warnings: [] }))
    }
  });

  return createActor(machine, { input: { cwd: '/test' } });
}

describe('env add integration — EnvStore round-trip', () => {
  beforeEach(() => {
    _resetOutputMode();
    process.env.CISCO_NO_PROMPT = '1';
  });

  afterEach(async () => {
    await store.remove(envName).catch(() => {});
    await store.clearActive().catch(() => {});
    delete process.env.CISCO_NO_PROMPT;
    _resetOutputMode();
  });

  test('adding an env persists all credential fields and env is retrievable', async () => {
    await store.add(envName, sampleCreds);
    const record = await store.get(envName);

    expect(record).not.toBeNull();
    expect(record!.name).toBe(envName);
    expect(record!.credentials.clientId).toBe(sampleCreds.clientId);
    expect(record!.credentials.clientSecret).toBe(sampleCreds.clientSecret);
    expect(record!.credentials.discoveryUrl).toBe(sampleCreds.discoveryUrl);
    expect(record!.credentials.tokenIntrospectionUrl).toBe(
      sampleCreds.tokenIntrospectionUrl
    );
  });

  test('after add, setting as active makes it retrievable as active', async () => {
    await store.add(envName, sampleCreds);
    await store.setActive(envName);

    const active = await store.getActive();
    expect(active).toBe(envName);
  });

  test('env add then set-active then get-active returns the same env credentials', async () => {
    await store.add(envName, sampleCreds);
    await store.setActive(envName);

    const activeName = await store.getActive();
    expect(activeName).not.toBeNull();

    const record = await store.get(activeName!);
    expect(record!.credentials.clientId).toBe(sampleCreds.clientId);
    expect(record!.credentials.clientSecret).toBe(sampleCreds.clientSecret);
  });

  test('overwriting an env with new credentials updates the store', async () => {
    await store.add(envName, sampleCreds);
    await store.add(envName, { ...sampleCreds, clientId: 'updated-id' });

    const record = await store.get(envName);
    expect(record!.credentials.clientId).toBe('updated-id');

    const list = await store.list();
    const ours = list.filter((r) => r.name === envName);
    expect(ours).toHaveLength(1);
  });
});

describe('credential prefill integration — machine wiring', () => {
  afterEach(async () => {
    await store.remove(envName).catch(() => {});
    await store.clearActive().catch(() => {});
  });

  test('active env credentials are merged into PROMPT_DONE config and machine reaches done', async () => {
    await store.add(envName, sampleCreds);
    await store.setActive(envName);

    const receivedConfigs: AuthConfig[] = [];
    const actor = makeInstallActor({
      runScaffold: async ({ config }) => {
        receivedConfigs.push(config);
        return { filesWritten: 1 };
      }
    });

    const reachedFinal = new Promise<string>((resolve) => {
      actor.subscribe(async (snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting') {
          const baseConfig: AuthConfig = {
            audience: 'workforce',
            provider: 'okta',
            appType: 'web-app',
            authFlow: 'auth-code-server',
            framework: 'nextjs'
          };

          const activeName = await store.getActive();
          let mergedConfig = baseConfig;
          if (activeName) {
            const activeEnv = await store.get(activeName);
            if (activeEnv) {
              mergedConfig = mergeCredentials(
                baseConfig,
                activeEnv.credentials
              );
            }
          }

          actor.send({
            type: 'PROMPT_DONE',
            config: mergedConfig,
            projectInfo: {
              framework: 'nextjs',
              srcDir: 'src',
              packageManager: 'bun'
            }
          });
        }
        if (s === 'done' || s === 'error' || s === 'cancelled') {
          resolve(s);
        }
      });
    });

    actor.start();
    const finalState = await reachedFinal;

    expect(finalState).toBe('done');
    expect(receivedConfigs).toHaveLength(1);

    const config = receivedConfigs[0]!;
    expect(config.credentials?.clientId).toBe(sampleCreds.clientId);
    expect(config.credentials?.clientSecret).toBe(sampleCreds.clientSecret);
    expect(config.credentials?.discoveryUrl).toBe(sampleCreds.discoveryUrl);

    actor.stop();
  });

  test('no active env — machine reaches done with unmodified base config', async () => {
    await store.clearActive();

    const receivedConfigs: AuthConfig[] = [];
    const actor = makeInstallActor({
      runScaffold: async ({ config }) => {
        receivedConfigs.push(config);
        return { filesWritten: 1 };
      }
    });

    const reachedFinal = new Promise<string>((resolve) => {
      actor.subscribe(async (snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting') {
          const baseConfig: AuthConfig = {
            audience: 'workforce',
            provider: 'okta',
            appType: 'web-app',
            authFlow: 'auth-code-server',
            framework: 'nextjs'
          };

          const activeName = await store.getActive();
          let mergedConfig = baseConfig;
          if (activeName) {
            const activeEnv = await store.get(activeName);
            if (activeEnv) {
              mergedConfig = mergeCredentials(
                baseConfig,
                activeEnv.credentials
              );
            }
          }

          actor.send({
            type: 'PROMPT_DONE',
            config: mergedConfig,
            projectInfo: {
              framework: 'nextjs',
              srcDir: 'src',
              packageManager: 'bun'
            }
          });
        }
        if (s === 'done' || s === 'error' || s === 'cancelled') {
          resolve(s);
        }
      });
    });

    actor.start();
    const finalState = await reachedFinal;

    expect(finalState).toBe('done');
    expect(receivedConfigs[0]!.credentials).toBeUndefined();

    actor.stop();
  });

  test('user-entered values override env credentials in merged config', async () => {
    await store.add(envName, sampleCreds);
    await store.setActive(envName);

    const receivedConfigs: AuthConfig[] = [];
    const actor = makeInstallActor({
      runScaffold: async ({ config }) => {
        receivedConfigs.push(config);
        return { filesWritten: 1 };
      }
    });

    const reachedFinal = new Promise<string>((resolve) => {
      actor.subscribe(async (snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting') {
          const userConfig: AuthConfig = {
            audience: 'workforce',
            provider: 'okta',
            appType: 'web-app',
            authFlow: 'auth-code-server',
            framework: 'nextjs',
            credentials: {
              clientId: 'user-override-id',
              clientSecret: 'user-override-secret'
            }
          };

          const activeName = await store.getActive();
          let mergedConfig = userConfig;
          if (activeName) {
            const activeEnv = await store.get(activeName);
            if (activeEnv) {
              mergedConfig = mergeCredentials(
                userConfig,
                activeEnv.credentials
              );
            }
          }

          actor.send({
            type: 'PROMPT_DONE',
            config: mergedConfig,
            projectInfo: {
              framework: 'nextjs',
              srcDir: 'src',
              packageManager: 'bun'
            }
          });
        }
        if (s === 'done' || s === 'error' || s === 'cancelled') {
          resolve(s);
        }
      });
    });

    actor.start();
    const finalState = await reachedFinal;

    expect(finalState).toBe('done');
    const config = receivedConfigs[0]!;
    expect(config.credentials?.clientId).toBe('user-override-id');
    expect(config.credentials?.clientSecret).toBe('user-override-secret');
    expect(config.credentials?.discoveryUrl).toBe(sampleCreds.discoveryUrl);

    actor.stop();
  });

  test('RETRY_WITH_REPROMPT allows updating config on retry — final config uses new values', async () => {
    let scaffoldCalls = 0;
    const receivedConfigs: AuthConfig[] = [];

    const actor = makeInstallActor({
      runScaffold: async ({ config }) => {
        scaffoldCalls++;
        receivedConfigs.push(config);
        if (scaffoldCalls === 1) {
          const err = new Error('scaffold transient failure');
          (err as unknown as Record<string, unknown>).retryable = true;
          throw err;
        }
        return { filesWritten: 1 };
      }
    });

    const reachedFinal = new Promise<string>((resolve) => {
      let seenAwaitingRetry = false;
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting' && !seenAwaitingRetry) {
          actor.send({
            type: 'PROMPT_DONE',
            config: {
              audience: 'workforce',
              provider: 'okta',
              appType: 'web-app',
              authFlow: 'auth-code-server',
              framework: 'nextjs',
              credentials: { clientId: 'original-id' }
            },
            projectInfo: {
              framework: 'nextjs',
              srcDir: 'src',
              packageManager: 'bun'
            }
          });
        }
        if (s === 'awaitingRetry') {
          seenAwaitingRetry = true;
          actor.send({ type: 'RETRY_WITH_REPROMPT' });
        }
        if (s === 'prompting' && seenAwaitingRetry) {
          actor.send({
            type: 'PROMPT_DONE',
            config: {
              audience: 'workforce',
              provider: 'okta',
              appType: 'web-app',
              authFlow: 'auth-code-server',
              framework: 'nextjs',
              credentials: {
                clientId: 'updated-id',
                clientSecret: 'updated-secret'
              }
            },
            projectInfo: {
              framework: 'nextjs',
              srcDir: 'src',
              packageManager: 'bun'
            }
          });
        }
        if (s === 'done' || s === 'error' || s === 'cancelled') {
          resolve(s);
        }
      });
    });

    actor.start();
    const finalState = await reachedFinal;

    expect(finalState).toBe('done');
    expect(scaffoldCalls).toBe(2);
    expect(receivedConfigs[0]!.credentials?.clientId).toBe('original-id');
    expect(receivedConfigs[1]!.credentials?.clientId).toBe('updated-id');
    expect(receivedConfigs[1]!.credentials?.clientSecret).toBe(
      'updated-secret'
    );

    actor.stop();
  });

  test('machine reaches done via env routing: detect → prompting → scaffold → validate → done', async () => {
    let detectCalled = false;
    let scaffoldCalled = false;

    const actor = makeInstallActor({
      detectFramework: async () => {
        detectCalled = true;
        return {
          framework: 'sveltekit',
          method: 'config-file',
          confidence: 'certain'
        };
      },
      runScaffold: async () => {
        scaffoldCalled = true;
        return { filesWritten: 3 };
      }
    });

    const states: string[] = [];
    const reachedFinal = new Promise<string>((resolve) => {
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (!states.includes(s)) {
          states.push(s);
        }
        if (s === 'prompting') {
          actor.send({
            type: 'PROMPT_DONE',
            config: {
              audience: 'workforce',
              provider: 'okta',
              appType: 'web-app',
              authFlow: 'auth-code-server',
              framework: 'sveltekit'
            },
            projectInfo: {
              framework: 'sveltekit',
              srcDir: 'src',
              packageManager: 'bun'
            }
          });
        }
        if (s === 'done' || s === 'error' || s === 'cancelled') {
          resolve(s);
        }
      });
    });

    actor.start();
    const finalState = await reachedFinal;

    expect(finalState).toBe('done');
    expect(detectCalled).toBe(true);
    expect(scaffoldCalled).toBe(true);
    expect(states).toContain('detecting');
    expect(states).toContain('prompting');
    expect(states).toContain('scaffolding');
    expect(states).toContain('validating');
    expect(states).toContain('done');

    actor.stop();
  });
});
