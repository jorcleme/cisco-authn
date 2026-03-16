import { setup, assign, fromPromise, createActor, not } from 'xstate';
import type { AuthConfig, Framework, ProjectInfo } from '../types.js';
import type {
  InstallContext,
  InstallEvent,
  MachineInput,
  DetectInput,
  DetectOutput,
  CopilotAuthOutput,
  AgentOutput,
  ScaffoldOutput,
  ValidateOutput,
} from './install-machine.types.js';
import { canRetry, hasCredentials, hasLLMProvider, isRetryable } from './guards.js';

function toError(err: unknown): Error {
  if (err instanceof Error) return err;
  if (typeof err === 'object' && err !== null && 'error' in err) {
    const inner = (err as { error: unknown }).error;
    if (inner instanceof Error) return inner;
  }
  return new Error(String(err));
}

function thrownIsRetryable(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'retryable' in err &&
    err.retryable === true
  );
}

export const installMachine = setup({
  types: {
    context: {} as InstallContext,
    events: {} as InstallEvent,
    input: {} as MachineInput,
  },

  guards: {
    canRetry,
    hasCredentials,
    isRetryable,
    hasLLMProvider,
    hasPrefilledConfig: ({ context }) =>
      context.prefilledConfig !== null && context.prefilledProjectInfo !== null,
  },

  actors: {
    runCopilotAuth: fromPromise<CopilotAuthOutput, { cwd: string }>(
      async ({ input: _input }) => {
        throw new Error('runCopilotAuth not implemented');
      },
    ),
    detectFramework: fromPromise<DetectOutput, DetectInput>(
      async ({ input: _input }) => {
        throw new Error('detectFramework not implemented');
      },
    ),
    runAgent: fromPromise<AgentOutput, {
      config: AuthConfig;
      projectInfo: ProjectInfo;
      cwd: string;
      copilotToken: string | null;
      model: string | null;
    }>(
      async ({ input: _input }) => {
        throw new Error('runAgent not implemented');
      },
    ),
    runScaffold: fromPromise<ScaffoldOutput, { config: AuthConfig; projectInfo: ProjectInfo; cwd: string }>(
      async ({ input: _input }) => {
        throw new Error('runScaffold not implemented');
      },
    ),
    runValidation: fromPromise<ValidateOutput, { cwd: string; framework: Framework }>(
      async ({ input: _input }) => {
        throw new Error('runValidation not implemented');
      },
    ),
  },
}).createMachine({
  id: 'install',
  initial: 'copilotAuth',

  context: ({ input }) => ({
    cwd: input.cwd,
    framework: null,
    config: null,
    projectInfo: null,
    prefilledConfig: input.prefilledConfig ?? null,
    prefilledProjectInfo: input.prefilledProjectInfo ?? null,
    error: null,
    retryCount: 0,
    detectionMethod: null,
    detectionConfidence: null,
    activeEnvName: null,
    retryFailedState: null,
    agentFilesWritten: null,
    copilotToken: null,
    model: input.model ?? null,
  }),

  on: {
    CANCEL: { target: '.cancelled' },
    ENV_LOADED: {
      actions: assign({
        activeEnvName: ({ event }) => event.envName,
      }),
    },
  },

  states: {
    copilotAuth: {
      on: {
        COPILOT_AUTH_DONE: {
          target: 'detecting',
          actions: assign({
            copilotToken: ({ event }) => event.token,
            error: () => null,
          }),
        },
        COPILOT_AUTH_SKIP: {
          target: 'detecting',
          actions: assign({ error: () => null }),
        },
        COPILOT_AUTH_FAIL: [
          {
            target: 'awaitingRetry',
            guard: ({ context, event }) => isRetryable({ event }) && canRetry({ context }),
            actions: assign({
              retryCount: ({ context }) => context.retryCount + 1,
              error: ({ event }) => event.error,
              retryFailedState: () => 'copilotAuth' as const,
            }),
          },
          {
            target: 'detecting',
            actions: assign({ error: () => null }),
          },
        ],
      },
      invoke: {
        src: 'runCopilotAuth',
        input: ({ context }) => ({ cwd: context.cwd }),
        onDone: [
          {
            target: 'detecting',
            guard: ({ event }) => event.output.skipped,
            actions: assign({ copilotToken: () => null, error: () => null }),
          },
          {
            target: 'detecting',
            actions: assign({
              copilotToken: ({ event }) => event.output.token,
              error: () => null,
            }),
          },
        ],
        onError: [
          {
            target: 'awaitingRetry',
            guard: ({ context, event }) => thrownIsRetryable(event.error) && canRetry({ context }),
            actions: assign({
              retryCount: ({ context }) => context.retryCount + 1,
              error: ({ event }) => toError(event.error),
              retryFailedState: () => 'copilotAuth' as const,
            }),
          },
          {
            target: 'detecting',
            actions: assign({ error: () => null }),
          },
        ],
      },
    },

    detecting: {
      on: {
        DETECT_DONE: {
          target: 'prompting',
          actions: assign({
            framework: ({ event }) => event.framework,
            detectionMethod: ({ event }) => event.method,
            detectionConfidence: ({ event }) => event.confidence,
            error: () => null,
          }),
        },
        DETECT_FAIL: [
          {
            target: 'awaitingRetry',
            guard: ({ context, event }) => isRetryable({ event }) && canRetry({ context }),
            actions: assign({
              retryCount: ({ context }) => context.retryCount + 1,
              error: ({ event }) => event.error,
              retryFailedState: () => 'detecting' as const,
            }),
          },
          {
            target: 'error',
            actions: assign({
              error: ({ event }) => event.error,
            }),
          },
        ],
      },
      invoke: {
        src: 'detectFramework',
        input: ({ context }) => ({ cwd: context.cwd, copilotToken: context.copilotToken }),
        onDone: [
          {
            target: 'agentExecution',
            guard: 'hasPrefilledConfig',
            actions: assign({
              framework: ({ event }) => event.output.framework,
              detectionMethod: ({ event }) => event.output.method,
              detectionConfidence: ({ event }) => event.output.confidence,
              config: ({ context }) => context.prefilledConfig!,
              projectInfo: ({ context }) => context.prefilledProjectInfo!,
              error: () => null,
            }),
          },
          {
            actions: assign({
              framework: ({ event }) => event.output.framework,
              detectionMethod: ({ event }) => event.output.method,
              detectionConfidence: ({ event }) => event.output.confidence,
              error: () => null,
            }),
            target: 'prompting',
          },
        ],
        onError: [
          {
            target: 'awaitingRetry',
            guard: ({ context, event }) => thrownIsRetryable(event.error) && canRetry({ context }),
            actions: assign({
              retryCount: ({ context }) => context.retryCount + 1,
              error: ({ event }) => toError(event.error),
              retryFailedState: () => 'detecting' as const,
            }),
          },
          {
            target: 'error',
            actions: assign({
              error: ({ event }) => toError(event.error),
            }),
          },
        ],
      },
    },

    prompting: {
      on: {
        PROMPT_DONE: {
          target: 'agentExecution',
          actions: assign({
            config: ({ event }) => event.config,
            projectInfo: ({ event }) => event.projectInfo,
          }),
        },
      },
    },

    agentExecution: {
      always: [
        {
          target: 'scaffolding',
          guard: not('hasLLMProvider'),
        },
      ],
      on: {
        AGENT_DONE: {
          target: 'scaffolding',
          actions: assign({
            agentFilesWritten: ({ event }) => event.filesWritten,
            error: () => null,
          }),
        },
        AGENT_FAIL: [
          {
            target: 'awaitingRetry',
            guard: ({ context, event }) => isRetryable({ event }) && canRetry({ context }),
            actions: assign({
              retryCount: ({ context }) => context.retryCount + 1,
              error: ({ event }) => event.error,
              retryFailedState: () => 'agentExecution' as const,
            }),
          },
          {
            target: 'scaffolding',
            actions: assign({ error: () => null }),
          },
        ],
      },
      invoke: {
        src: 'runAgent',
        input: ({ context }) => ({
          config: context.config!,
          projectInfo: context.projectInfo!,
          cwd: context.cwd,
          copilotToken: context.copilotToken,
          model: context.model,
        }),
        onDone: {
          target: 'scaffolding',
          actions: assign({
            agentFilesWritten: ({ event }) => event.output.filesWritten,
            error: () => null,
          }),
        },
        onError: [
          {
            target: 'awaitingRetry',
            guard: ({ context, event }) => thrownIsRetryable(event.error) && canRetry({ context }),
            actions: assign({
              retryCount: ({ context }) => context.retryCount + 1,
              error: ({ event }) => toError(event.error),
              retryFailedState: () => 'agentExecution' as const,
            }),
          },
          {
            target: 'scaffolding',
            actions: assign({ error: () => null }),
          },
        ],
      },
    },

    scaffolding: {
      on: {
        SCAFFOLD_DONE: {
          target: 'validating',
          actions: assign({ error: () => null }),
        },
        SCAFFOLD_FAIL: [
          {
            target: 'awaitingRetry',
            guard: ({ context, event }) => isRetryable({ event }) && canRetry({ context }),
            actions: assign({
              retryCount: ({ context }) => context.retryCount + 1,
              error: ({ event }) => event.error,
              retryFailedState: () => 'scaffolding' as const,
            }),
          },
          {
            target: 'error',
            actions: assign({
              error: ({ event }) => event.error,
            }),
          },
        ],
      },
      invoke: {
        src: 'runScaffold',
        input: ({ context }) => ({
          config: context.config!,
          projectInfo: context.projectInfo!,
          cwd: context.cwd,
        }),
        onDone: {
          target: 'validating',
          actions: assign({ error: () => null }),
        },
        onError: [
          {
            target: 'awaitingRetry',
            guard: ({ context, event }) => thrownIsRetryable(event.error) && canRetry({ context }),
            actions: assign({
              retryCount: ({ context }) => context.retryCount + 1,
              error: ({ event }) => toError(event.error),
              retryFailedState: () => 'scaffolding' as const,
            }),
          },
          {
            target: 'error',
            actions: assign({
              error: ({ event }) => toError(event.error),
            }),
          },
        ],
      },
    },

    validating: {
      on: {
        VALIDATE_DONE: {
          target: 'done',
          actions: assign({ error: () => null }),
        },
        VALIDATE_FAIL: [
          {
            target: 'awaitingRetry',
            guard: ({ context, event }) => isRetryable({ event }) && canRetry({ context }),
            actions: assign({
              retryCount: ({ context }) => context.retryCount + 1,
              error: ({ event }) => event.error,
              retryFailedState: () => 'validating' as const,
            }),
          },
          {
            target: 'error',
            actions: assign({
              error: ({ event }) => event.error,
            }),
          },
        ],
      },
      invoke: {
        src: 'runValidation',
        input: ({ context }) => ({
          cwd: context.cwd,
          framework: context.framework!,
        }),
        onDone: {
          target: 'done',
          actions: assign({ error: () => null }),
        },
        onError: [
          {
            target: 'awaitingRetry',
            guard: ({ context, event }) => thrownIsRetryable(event.error) && canRetry({ context }),
            actions: assign({
              retryCount: ({ context }) => context.retryCount + 1,
              error: ({ event }) => toError(event.error),
              retryFailedState: () => 'validating' as const,
            }),
          },
          {
            target: 'error',
            actions: assign({
              error: ({ event }) => toError(event.error),
            }),
          },
        ],
      },
    },

    awaitingRetry: {
      on: {
        RETRY: [
          {
            target: 'copilotAuth',
            guard: ({ context }) => context.retryFailedState === 'copilotAuth',
            actions: assign({ retryFailedState: () => null }),
          },
          {
            target: 'detecting',
            guard: ({ context }) => context.retryFailedState === 'detecting',
            actions: assign({ retryFailedState: () => null }),
          },
          {
            target: 'agentExecution',
            guard: ({ context }) => context.retryFailedState === 'agentExecution',
            actions: assign({ retryFailedState: () => null }),
          },
          {
            target: 'scaffolding',
            guard: ({ context }) => context.retryFailedState === 'scaffolding',
            actions: assign({ retryFailedState: () => null }),
          },
          {
            target: 'validating',
            guard: ({ context }) => context.retryFailedState === 'validating',
            actions: assign({ retryFailedState: () => null }),
          },
        ],
        RETRY_WITH_REPROMPT: {
          target: 'prompting',
          actions: assign({ retryFailedState: () => null }),
        },
        CANCEL: { target: 'cancelled' },
      },
    },

    done: { type: 'final' },
    cancelled: { type: 'final' },
    error: { type: 'final' },
  },
});

export default installMachine;

export const createInstallActor = (input: MachineInput) =>
  createActor(installMachine, { input });
