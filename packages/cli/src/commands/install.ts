import * as p from '@clack/prompts';
import pc from 'picocolors';
import { collectAuthConfig } from '../prompts.js';
import { scaffold } from '../scaffolder.js';
import {
  detectFramework,
  detectPackageManager,
  detectSrcDir
} from '../detect.js';
import { detectFrameworkWithAI } from '../detect-agent.js';
import { runAuthAgent } from '../agent-runner.js';
import { runCopilotDeviceAuth } from '../auth/github-copilot-auth.js';
import {
  getCopilotToken,
  saveCopilotToken,
  hasCachedToken
} from '../auth/copilot-token-manager.js';
import { CopilotProvider } from '../llm/providers/copilot-provider.js';
import { AnthropicProvider } from '../llm/providers/anthropic-provider.js';
import type { AgentLLMClient } from '../llm/agent-llm-client.js';
import { getFrameworkConfig } from '../lib/framework-config.js';
import { envStore } from '../lib/env-store.js';
import type {
  AppType,
  Audience,
  AuthCredentials,
  AuthConfig,
  DuoEnvironment,
  Framework,
  ProjectInfo,
  Provider
} from '../types.js';
import { deriveAuthFlow } from '../types.js';
import { NDJSONEmitter, createEvent } from '../streaming/ndjson-emitter.js';
import { installMachine } from '../machine/install-machine.js';
import type {
  AgentOutput,
  CopilotAuthOutput,
  DetectOutput,
  ScaffoldOutput,
  ValidateOutput
} from '../machine/install-machine.types.js';
import { createActor, fromPromise } from 'xstate';
import { isJsonMode } from '../utils/output.js';

export function mergeCredentials(
  config: AuthConfig,
  activeEnvCreds: AuthCredentials | null
): AuthConfig {
  if (!activeEnvCreds) return config;

  const existing = config.credentials ?? {};
  const merged: AuthCredentials = {
    clientId: existing.clientId ?? activeEnvCreds.clientId,
    clientSecret: existing.clientSecret ?? activeEnvCreds.clientSecret,
    discoveryUrl: existing.discoveryUrl ?? activeEnvCreds.discoveryUrl,
    tokenIntrospectionUrl:
      existing.tokenIntrospectionUrl ?? activeEnvCreds.tokenIntrospectionUrl
  };

  return {
    ...config,
    credentials: Object.values(merged).some(
      (value) => typeof value === 'string' && value.length > 0
    )
      ? merged
      : undefined
  };
}

export interface InstallCommandOptions {
  cwd?: string;
  json?: boolean;
  intro?: boolean;
  framework?: Framework;
  clientId?: string;
  clientSecret?: string;
  discoveryUrl?: string;
  audience?: Audience;
  provider?: Provider;
  appType?: AppType;
  duoEnvironment?: DuoEnvironment;
  model?: string;
  yes?: boolean;
}

export function canSkipPrompts(opts: InstallCommandOptions): boolean {
  return validatePrefillFlags(opts).isComplete;
}

export function validatePrefillFlags(opts: InstallCommandOptions): {
  isComplete: boolean;
  missing: Array<'framework' | 'audience' | 'provider' | 'appType'>;
} {
  const required = [
    { key: 'framework', present: Boolean(opts.framework) },
    { key: 'audience', present: Boolean(opts.audience) },
    { key: 'provider', present: Boolean(opts.provider) },
    { key: 'appType', present: Boolean(opts.appType) }
  ] as const;

  const missing = required
    .filter((entry) => !entry.present)
    .map((entry) => entry.key);

  return {
    isComplete: missing.length === 0,
    missing
  };
}

export function resolveRetryMode(
  options: Pick<InstallCommandOptions, 'yes'>
): 'auto' | 'prompt' {
  return options.yes || isJsonMode() ? 'auto' : 'prompt';
}

export function buildConfigFromFlags(
  opts: InstallCommandOptions,
  cwd: string
): { config: AuthConfig; projectInfo: ProjectInfo } {
  const framework = opts.framework!;
  const srcDir = detectSrcDir(cwd, framework);
  const packageManager = detectPackageManager(cwd);

  const partialConfig: Omit<AuthConfig, 'authFlow'> = {
    audience: opts.audience! as Audience,
    provider: opts.provider! as Provider,
    appType: opts.appType! as AppType,
    framework,
    duoEnvironment: opts.duoEnvironment as DuoEnvironment | undefined,
    credentials:
      opts.clientId || opts.clientSecret
        ? {
            clientId: opts.clientId,
            clientSecret: opts.clientSecret,
            discoveryUrl: opts.discoveryUrl
          }
        : undefined
  };

  const config: AuthConfig = {
    ...partialConfig,
    authFlow: deriveAuthFlow(partialConfig)
  };

  return { config, projectInfo: { framework, srcDir, packageManager } };
}

function resolveLLMClient(copilotToken: string | null): AgentLLMClient | null {
  if (copilotToken) return new CopilotProvider(copilotToken);
  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  if (anthropicKey) return new AnthropicProvider(anthropicKey);
  return null;
}

export async function runInstallCommand(
  options: InstallCommandOptions = {}
): Promise<void> {
  const cwd = options.cwd ?? process.cwd();
  const emitter = new NDJSONEmitter();
  let spinner: ReturnType<typeof p.spinner> | null = null;
  let promptInFlight = false;
  let retryPromptInFlight = false;
  let resolved = false;
  let interrupted = false;
  let previousState = '';

  emitter.emit(createEvent('cli:start', 'info', { cwd }));

  const prefillValidation = validatePrefillFlags(options);
  if (
    options.framework ||
    options.audience ||
    options.provider ||
    options.appType ||
    options.clientId ||
    options.clientSecret ||
    options.discoveryUrl
  ) {
    emitter.emit(
      createEvent(
        'install:flags-validated',
        prefillValidation.isComplete ? 'success' : 'warn',
        {
          validForNonInteractive: prefillValidation.isComplete,
          missingRequired: prefillValidation.missing,
          hasClientId: Boolean(options.clientId),
          hasClientSecret: Boolean(options.clientSecret),
          hasDiscoveryUrl: Boolean(options.discoveryUrl)
        }
      )
    );
  }

  if (options.intro !== false) {
    p.intro('create-cisco-authn');
  }

  let prefilledConfig: AuthConfig | undefined;
  let prefilledProjectInfo: ProjectInfo | undefined;
  if (canSkipPrompts(options)) {
    emitter.emit(
      createEvent('install:non-interactive', 'info', {
        framework: options.framework,
        audience: options.audience,
        provider: options.provider,
        appType: options.appType,
        duoEnvironment: options.duoEnvironment,
        hasClientId: Boolean(options.clientId),
        hasClientSecret: Boolean(options.clientSecret),
        hasDiscoveryUrl: Boolean(options.discoveryUrl),
        yes: Boolean(options.yes)
      })
    );
    const prefilled = buildConfigFromFlags(options, cwd);
    prefilledConfig = prefilled.config;
    prefilledProjectInfo = prefilled.projectInfo;
  }

  const runtimeMachine = installMachine.provide({
    actors: {
      runCopilotAuth: fromPromise<CopilotAuthOutput, { cwd: string }>(
        async () => {
          emitter.emit(createEvent('copilot:auth-start', 'info', {}));

          if (hasCachedToken()) {
            const cached = await getCopilotToken();
            if (cached) {
              emitter.emit(
                createEvent('copilot:auth-complete', 'success', {
                  source: 'cache'
                })
              );
              return { token: cached, skipped: false };
            }
          }

          emitter.emit(createEvent('copilot:auth-device-code', 'info', {}));

          let deviceCodeData: {
            userCode: string;
            verificationUri: string;
          } | null = null;

          const { token, expiresAt } = await runCopilotDeviceAuth({
            onDeviceCode: (code) => {
              deviceCodeData = {
                userCode: code.user_code,
                verificationUri: code.verification_uri
              };
              emitter.emit(
                createEvent('copilot:auth-device-code', 'info', {
                  userCode: code.user_code,
                  verificationUri: code.verification_uri,
                  expiresIn: code.expires_in
                })
              );

              p.log.step('Login with GitHub Copilot');
              p.log.message(
                [
                  '',
                  `  ${pc.dim('Navigate to:')}  ${pc.cyan(pc.bold(code.verification_uri))}`,
                  `  ${pc.dim('Enter code: ')}  ${pc.yellow(pc.bold(code.user_code))}`,
                  ''
                ].join('\n')
              );
            },
            onWaiting: () => {
              emitter.emit(createEvent('copilot:auth-waiting', 'info', {}));
            }
          });

          saveCopilotToken('', token, expiresAt);
          emitter.emit(
            createEvent('copilot:auth-complete', 'success', {
              source: 'device-flow',
              userCode: deviceCodeData!.userCode
            })
          );
          p.log.success('GitHub Copilot authorized');

          return { token, skipped: false };
        }
      ),

      detectFramework: fromPromise<DetectOutput, { cwd: string }>(
        async ({ input }) => {
          const detected = detectFramework(input.cwd);

          if (!detected) {
            return {
              framework: 'vanilla' as const,
              method: 'manual' as const,
              confidence: 'unsure' as const
            };
          }

          if (detected.confidence === 'certain') {
            return {
              framework: detected.framework,
              method: 'config-file' as const,
              confidence: 'certain' as const
            };
          }

          const aiResult = await detectFrameworkWithAI(input.cwd);
          if (aiResult) {
            return {
              framework: aiResult.framework,
              method: 'ai-agent' as const,
              confidence: aiResult.confidence
            };
          }

          return {
            framework: detected.framework,
            method: 'package-json' as const,
            confidence:
              detected.confidence === 'ambiguous'
                ? 'unsure'
                : detected.confidence
          };
        }
      ),

      runAgent: fromPromise<
        AgentOutput,
        {
          config: AuthConfig;
          projectInfo: ProjectInfo;
          cwd: string;
          copilotToken: string | null;
          model: string | null;
        }
      >(async ({ input }) => {
        const llmClient = resolveLLMClient(input.copilotToken);

        if (!llmClient) {
          emitter.emit(
            createEvent('agent:skipped', 'info', { reason: 'no-llm-provider' })
          );
          return { filesWritten: 0, ran: false };
        }

        const agentSpinner = p.spinner();
        agentSpinner.start(
          `${llmClient.providerName === 'github-copilot' ? 'Copilot' : 'Claude'} is analyzing your project and preparing auth changes...`
        );
        emitter.emit(
          createEvent('agent:start', 'info', {
            framework: input.config.framework,
            provider: llmClient.providerName
          })
        );

        const result = await runAuthAgent({
          config: input.config,
          projectInfo: input.projectInfo,
          cwd: input.cwd,
          model: input.model,
          llmClient,
          onProgress: (message) => {
            agentSpinner.message(message);
            emitter.emit(createEvent('agent:progress', 'info', { message }));
          }
        });

        if (!result) {
          agentSpinner.stop('Agent skipped — falling back to static templates');
          emitter.emit(
            createEvent('agent:skipped', 'info', { reason: 'agent-error' })
          );
          return { filesWritten: 0, ran: false };
        }

        const agentSummary =
          result.filesWritten > 0
            ? `Agent wrote ${result.filesWritten} file${result.filesWritten !== 1 ? 's' : ''}`
            : 'Agent prepared recommendations; applying static templates';

        agentSpinner.stop(agentSummary);
        emitter.emit(
          createEvent('agent:complete', 'success', {
            filesWritten: result.filesWritten,
            summary: agentSummary
          })
        );
        return result;
      }),

      runScaffold: fromPromise<
        ScaffoldOutput,
        { config: AuthConfig; projectInfo: ProjectInfo; cwd: string }
      >(async ({ input }) => {
        await scaffold(
          {
            config: input.config,
            projectInfo: input.projectInfo,
            overwrite: true
          },
          input.cwd
        );

        return { filesWritten: 0 };
      }),

      runValidation: fromPromise<
        ValidateOutput,
        { cwd: string; framework: AuthConfig['framework'] }
      >(async () => ({ warnings: [] }))
    }
  });

  const actor = createActor(runtimeMachine, {
      input: {
        cwd,
        jsonMode: options.json,
        prefilledConfig,
        prefilledProjectInfo,
        model: options.model
      }
    });

  const installPromise = new Promise<void>((resolve, reject) => {
    const subscription = actor.subscribe((snapshot) => {
      const state = String(snapshot.value);
      if (state !== previousState) {
        if (state === 'copilotAuth') {
          emitter.emit(createEvent('copilot:auth-start', 'info', {}));
        }

        if (state === 'detecting') {
          emitter.emit(createEvent('detection:start', 'info', { cwd }));
        }

        if (state === 'prompting') {
          emitter.emit(
            createEvent('detection:complete', 'success', {
              framework: snapshot.context.framework,
              confidence: snapshot.context.detectionConfidence,
              method: snapshot.context.detectionMethod
            })
          );
          emitter.emit(createEvent('prompting:start', 'info', {}));
        }

        if (state === 'agentExecution') {
          emitter.emit(
            createEvent('prompting:complete', 'success', {
              framework: snapshot.context.projectInfo?.framework,
              appType: snapshot.context.config?.appType,
              provider: snapshot.context.config?.provider,
              audience: snapshot.context.config?.audience
            })
          );
        }

        if (state === 'scaffolding') {
          spinner = p.spinner();
          spinner.start('Writing auth files...');
          emitter.emit(
            createEvent('scaffold:start', 'info', {
              framework: snapshot.context.projectInfo?.framework
            })
          );
        }

        if (state === 'validating') {
          if (spinner) {
            spinner.stop('Auth files written');
            spinner = null;
          }
          emitter.emit(
            createEvent('scaffold:complete', 'success', {
              framework: snapshot.context.projectInfo?.framework
            })
          );
          emitter.emit(
            createEvent('validation:start', 'info', {
              framework: snapshot.context.projectInfo?.framework
            })
          );
        }

        if (state === 'done') {
          if (spinner) {
            spinner.stop('Auth files written');
            spinner = null;
          }
          emitter.emit(
            createEvent('validation:complete', 'success', {
              framework: snapshot.context.projectInfo?.framework,
              warnings: 0
            })
          );
          emitter.emit(
            createEvent('done', 'success', {
              framework: snapshot.context.projectInfo?.framework
            })
          );

          if (snapshot.context.projectInfo) {
            const fwConfig = getFrameworkConfig(
              snapshot.context.projectInfo.framework
            );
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

          const message =
            snapshot.context.error?.message ?? 'Unknown install error';
          emitter.emit(
            createEvent('error', 'error', { stage: 'install', message })
          );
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
        const errorMessage =
          snapshot.context.error?.message ?? 'An error occurred';

        if (resolveRetryMode(options) === 'auto') {
          emitter.emit(
            createEvent('retry:confirmed', 'info', {
              failedState,
              auto: true,
              reason: options.yes ? 'yes-flag' : 'json-mode'
            })
          );
          actor.send({ type: 'RETRY' });
          retryPromptInFlight = false;
          return;
        }

        emitter.emit(
          createEvent('retry:prompt-shown', 'warn', {
            failedState,
            retryCount: snapshot.context.retryCount
          })
        );
        (async () => {
          const choice = await p.select({
            message: `${errorMessage}\n  What would you like to do? (attempt ${snapshot.context.retryCount} of 3)`,
            options: [
              { value: 'retry', label: 'Retry with same config' },
              { value: 'reprompt', label: 'Re-enter configuration and retry' },
              { value: 'cancel', label: 'Cancel' }
            ]
          });
          if (p.isCancel(choice) || choice === 'cancel') {
            emitter.emit(
              createEvent('retry:cancelled', 'info', { failedState })
            );
            actor.send({ type: 'CANCEL' });
          } else if (choice === 'reprompt') {
            emitter.emit(
              createEvent('retry:reprompting', 'info', { failedState })
            );
            actor.send({ type: 'RETRY_WITH_REPROMPT' });
          } else {
            emitter.emit(
              createEvent('retry:confirmed', 'info', { failedState })
            );
            actor.send({ type: 'RETRY' });
          }
          retryPromptInFlight = false;
        })().catch((error: unknown) => {
          const message =
            error instanceof Error ? error.message : String(error);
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
              emitter.emit(
                createEvent('env:loaded', 'info', { name: activeEnvName })
              );
              p.log.message(`Using active environment: ${activeEnvName}`);
            }
          }

          actor.send({
            type: 'PROMPT_DONE',
            config: mergedConfig,
            projectInfo
          });

          promptInFlight = false;
        })().catch((error: unknown) => {
          const message =
            error instanceof Error ? error.message : String(error);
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
