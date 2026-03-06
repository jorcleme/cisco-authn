import * as p from '@clack/prompts';
import { collectAuthConfig } from '../prompts.js';
import { scaffold } from '../scaffolder.js';
import { detectFramework } from '../detect.js';
import { getFrameworkConfig } from '../lib/framework-config.js';
import { envStore } from '../lib/env-store.js';
import type { AuthCredentials, AuthConfig, ProjectInfo } from '../types.js';
import { NDJSONEmitter, createEvent } from '../streaming/ndjson-emitter.js';
import { installMachine } from '../machine/install-machine.js';
import type { DetectOutput, ScaffoldOutput, ValidateOutput } from '../machine/install-machine.types.js';
import { createActor, fromPromise } from 'xstate';

export function mergeCredentials(config: AuthConfig, activeEnvCreds: AuthCredentials | null): AuthConfig {
  if (!activeEnvCreds) return config;

  const existing = config.credentials ?? {};
  const merged: AuthCredentials = {
    clientId: existing.clientId ?? activeEnvCreds.clientId,
    clientSecret: existing.clientSecret ?? activeEnvCreds.clientSecret,
    discoveryUrl: existing.discoveryUrl ?? activeEnvCreds.discoveryUrl,
    tokenIntrospectionUrl: existing.tokenIntrospectionUrl ?? activeEnvCreds.tokenIntrospectionUrl,
  };

  return {
    ...config,
    credentials: Object.values(merged).some((value) => typeof value === 'string' && value.length > 0)
      ? merged
      : undefined,
  };
}

export interface InstallCommandOptions {
  cwd?: string;
  json?: boolean;
  intro?: boolean;
}

export async function runInstallCommand(options: InstallCommandOptions = {}): Promise<void> {
  const cwd = options.cwd ?? process.cwd();
  const emitter = new NDJSONEmitter();
  let spinner: ReturnType<typeof p.spinner> | null = null;
  let promptInFlight = false;
  let retryPromptInFlight = false;
  let resolved = false;
  let interrupted = false;
  let previousState = '';

  emitter.emit(createEvent('cli:start', 'info', { cwd }));

  if (options.intro !== false) {
    p.intro('create-cisco-authkit');
  }

  const runtimeMachine = installMachine.provide({
    actors: {
      detectFramework: fromPromise<DetectOutput, { cwd: string }>(async ({ input }) => {
        const detected = detectFramework(input.cwd);
        if (!detected) {
          return {
            framework: 'vanilla' as const,
            method: 'manual' as const,
            confidence: 'unsure' as const,
          };
        }

        const method =
          detected.confidence === 'certain'
            ? 'config-file'
            : 'package-json';

        return {
          framework: detected.framework,
          method,
          confidence: detected.confidence === 'ambiguous' ? 'unsure' : detected.confidence,
        };
      }),
      runScaffold: fromPromise<ScaffoldOutput, { config: AuthConfig; projectInfo: ProjectInfo; cwd: string }>(async ({ input }) => {
        await scaffold(
          {
            config: input.config,
            projectInfo: input.projectInfo,
            overwrite: true,
          },
          input.cwd,
        );

        return { filesWritten: 0 };
      }),
      runValidation: fromPromise<ValidateOutput, { cwd: string; framework: AuthConfig['framework'] }>(async () => ({ warnings: [] })),
    },
  });

  const actor = createActor(runtimeMachine, {
    input: {
      cwd,
      jsonMode: options.json,
    },
  });

  const installPromise = new Promise<void>((resolve, reject) => {
    const subscription = actor.subscribe((snapshot) => {
      const state = String(snapshot.value);
      if (state !== previousState) {
        if (state === 'detecting') {
          emitter.emit(createEvent('detection:start', 'info', { cwd }));
        }

        if (state === 'prompting') {
          emitter.emit(
            createEvent('detection:complete', 'success', {
              framework: snapshot.context.framework,
              confidence: snapshot.context.detectionConfidence,
              method: snapshot.context.detectionMethod,
            }),
          );
          emitter.emit(createEvent('prompting:start', 'info', {}));
        }

        if (state === 'scaffolding') {
          emitter.emit(
            createEvent('prompting:complete', 'success', {
              framework: snapshot.context.projectInfo?.framework,
              appType: snapshot.context.config?.appType,
              provider: snapshot.context.config?.provider,
              audience: snapshot.context.config?.audience,
            }),
          );
          spinner = p.spinner();
          spinner.start('Writing auth files...');
          emitter.emit(createEvent('scaffold:start', 'info', { framework: snapshot.context.projectInfo?.framework }));
        }

        if (state === 'validating') {
          if (spinner) {
            spinner.stop('Auth files written');
            spinner = null;
          }
          emitter.emit(createEvent('scaffold:complete', 'success', { framework: snapshot.context.projectInfo?.framework }));
          emitter.emit(createEvent('validation:start', 'info', { framework: snapshot.context.projectInfo?.framework }));
        }

        if (state === 'done') {
          if (spinner) {
            spinner.stop('Auth files written');
            spinner = null;
          }
          emitter.emit(createEvent('validation:complete', 'success', { framework: snapshot.context.projectInfo?.framework, warnings: 0 }));
          emitter.emit(createEvent('done', 'success', { framework: snapshot.context.projectInfo?.framework }));

          if (snapshot.context.projectInfo) {
            const fwConfig = getFrameworkConfig(snapshot.context.projectInfo.framework);
            p.note(fwConfig.ui.nextSteps.join('\n'), 'Next Steps');
          }
          p.outro('Auth is wired. Read AUTH.md for CCI registration steps.');
          resolved = true;
          subscription.unsubscribe();
          resolve();
        }

        if (state === 'error') {
          if (spinner) {
            spinner.stop('Failed to write auth files');
            spinner = null;
          }

          const message = snapshot.context.error?.message ?? 'Unknown install error';
          emitter.emit(createEvent('error', 'error', { stage: 'install', message }));
          p.log.error(message);
          resolved = true;
          subscription.unsubscribe();
          reject(snapshot.context.error ?? new Error(message));
        }

        if (state === 'cancelled') {
          if (spinner) {
            spinner.stop('Cancelled');
            spinner = null;
          }
          p.cancel('Setup cancelled.');
          resolved = true;
          subscription.unsubscribe();
          reject(new Error('INSTALL_CANCELLED'));
        }

        previousState = state;
      }

      if (state === 'awaitingRetry' && !retryPromptInFlight) {
        retryPromptInFlight = true;
        const failedState = snapshot.context.retryFailedState ?? 'unknown';
        const errorMessage = snapshot.context.error?.message ?? 'An error occurred';
        emitter.emit(createEvent('retry:prompt-shown', 'warn', { failedState, retryCount: snapshot.context.retryCount }));
        (async () => {
          const shouldRetry = await p.confirm({
            message: `${errorMessage}\n  Retry ${failedState}? (attempt ${snapshot.context.retryCount} of 3)`,
            initialValue: true,
          });
          if (p.isCancel(shouldRetry) || shouldRetry === false) {
            emitter.emit(createEvent('retry:cancelled', 'info', { failedState }));
            actor.send({ type: 'CANCEL' });
          } else {
            emitter.emit(createEvent('retry:confirmed', 'info', { failedState }));
            actor.send({ type: 'RETRY' });
          }
          retryPromptInFlight = false;
        })().catch((error: unknown) => {
          const message = error instanceof Error ? error.message : String(error);
          p.log.error(message);
          actor.send({ type: 'CANCEL' });
          retryPromptInFlight = false;
        });
      }

      if (state === 'prompting' && !promptInFlight) {
        promptInFlight = true;
        (async () => {
          const { config, projectInfo } = await collectAuthConfig(cwd);

          let mergedConfig = config;
          const activeEnvName = await envStore.getActive();
          if (activeEnvName) {
            const activeEnv = await envStore.get(activeEnvName);
            if (activeEnv) {
              mergedConfig = mergeCredentials(config, activeEnv.credentials);
              actor.send({ type: 'ENV_LOADED', envName: activeEnvName });
              emitter.emit(createEvent('env:loaded', 'info', { name: activeEnvName }));
              p.log.message(`Using active environment: ${activeEnvName}`);
            }
          }

          actor.send({
            type: 'PROMPT_DONE',
            config: mergedConfig,
            projectInfo,
          });

          promptInFlight = false;
        })().catch((error: unknown) => {
          const message = error instanceof Error ? error.message : String(error);
          p.log.error(message);
          actor.send({ type: 'CANCEL' });
          promptInFlight = false;
        });
      }
    });
  });

  const onSigint = () => {
    interrupted = true;
    actor.send({ type: 'CANCEL' });
  };

  process.once('SIGINT', onSigint);
  actor.start();

  try {
    await installPromise;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === 'INSTALL_CANCELLED') {
      process.exit(interrupted ? 130 : 2);
    }
    process.exit(1);
  } finally {
    process.removeListener('SIGINT', onSigint);
    if (!resolved) {
      actor.stop();
    }
  }
}
