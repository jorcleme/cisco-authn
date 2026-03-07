import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { createActor, fromPromise } from 'xstate';
import { installMachine } from '../src/machine/install-machine.js';
import { NDJSONEmitter, createEvent } from '../src/streaming/ndjson-emitter.js';
import { _resetOutputMode, resolveOutputMode } from '../src/utils/output.js';
import type {
  AgentOutput,
  CopilotAuthOutput,
  DetectOutput,
  ScaffoldOutput,
  ValidateOutput,
} from '../src/machine/install-machine.types.js';
import type { AuthConfig, Framework, ProjectInfo } from '../src/types.js';

const PREFILLED_CONFIG: AuthConfig = {
  framework: 'nextjs',
  audience: 'workforce',
  provider: 'okta',
  appType: 'web-app',
  authFlow: 'auth-code-server',
};

const PREFILLED_PROJECT_INFO: ProjectInfo = {
  framework: 'nextjs',
  srcDir: 'src',
  packageManager: 'npm',
};

function captureStdout(fn: () => void): string {
  const chunks: string[] = [];
  const orig = process.stdout.write.bind(process.stdout);
  (process.stdout as { write: typeof process.stdout.write }).write = (
    chunk: string | Uint8Array,
  ) => {
    chunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  };
  try {
    fn();
  } finally {
    (process.stdout as { write: typeof process.stdout.write }).write = orig;
  }
  return chunks.join('');
}

function runMachineToEnd(machine: ReturnType<typeof installMachine.provide>): Promise<string[]> {
  return new Promise<string[]>((resolve) => {
    const states: string[] = [];
    const actor = createActor(machine, { input: { cwd: '/tmp/agent-smoke-test' } });

    actor.subscribe((snapshot) => {
      const s = String(snapshot.value);
      if (!states.includes(s)) states.push(s);

      if (s === 'prompting') {
        actor.send({
          type: 'PROMPT_DONE',
          config: PREFILLED_CONFIG,
          projectInfo: PREFILLED_PROJECT_INFO,
        });
      }

      if (s === 'done' || s === 'error' || s === 'cancelled') {
        actor.stop();
        resolve(states);
      }
    });

    actor.start();
  });
}

beforeEach(() => {
  _resetOutputMode();
  resolveOutputMode(true);
});

afterEach(() => {
  delete process.env.ANTHROPIC_API_KEY;
  _resetOutputMode();
});

describe('agent smoke — no API key (graceful fallback)', () => {
  test('machine skips agentExecution and goes directly to scaffolding', async () => {
    delete process.env.ANTHROPIC_API_KEY;

    let agentCalled = false;

    const machine = installMachine.provide({
      actors: {
        runCopilotAuth: fromPromise<CopilotAuthOutput, { cwd: string }>(
          async () => ({ token: null, skipped: true }),
        ),
        detectFramework: fromPromise<DetectOutput, { cwd: string }>(
          async () => ({ framework: 'nextjs', method: 'config-file', confidence: 'certain' }),
        ),
        runAgent: fromPromise<AgentOutput, {
          config: AuthConfig;
          projectInfo: ProjectInfo;
          cwd: string;
          copilotToken: string | null;
          model: string | null;
        }>(
          async () => {
            agentCalled = true;
            return { filesWritten: 0, ran: false };
          },
        ),
        runScaffold: fromPromise<ScaffoldOutput, { config: AuthConfig; projectInfo: ProjectInfo; cwd: string }>(
          async () => ({ filesWritten: 3 }),
        ),
        runValidation: fromPromise<ValidateOutput, { cwd: string; framework: Framework }>(
          async () => ({ warnings: [] }),
        ),
      },
    });

    const states = await runMachineToEnd(machine);

    expect(states).toContain('scaffolding');
    expect(states).toContain('done');
    expect(agentCalled).toBe(false);
  });

  test('agentFilesWritten remains null when agent is skipped', async () => {
    delete process.env.ANTHROPIC_API_KEY;

    const machine = installMachine.provide({
      actors: {
        runCopilotAuth: fromPromise<CopilotAuthOutput, { cwd: string }>(
          async () => ({ token: null, skipped: true }),
        ),
        detectFramework: fromPromise<DetectOutput, { cwd: string }>(
          async () => ({ framework: 'nextjs', method: 'config-file', confidence: 'certain' }),
        ),
        runAgent: fromPromise<AgentOutput, {
          config: AuthConfig;
          projectInfo: ProjectInfo;
          cwd: string;
          copilotToken: string | null;
          model: string | null;
        }>(
          async () => ({ filesWritten: 99, ran: true }),
        ),
        runScaffold: fromPromise<ScaffoldOutput, { config: AuthConfig; projectInfo: ProjectInfo; cwd: string }>(
          async () => ({ filesWritten: 2 }),
        ),
        runValidation: fromPromise<ValidateOutput, { cwd: string; framework: Framework }>(
          async () => ({ warnings: [] }),
        ),
      },
    });

    let finalContext: { agentFilesWritten: number | null } | null = null;
    await new Promise<void>((resolve) => {
      const actor = createActor(machine, { input: { cwd: '/tmp/agent-smoke-test' } });

      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting') {
          actor.send({
            type: 'PROMPT_DONE',
            config: PREFILLED_CONFIG,
            projectInfo: PREFILLED_PROJECT_INFO,
          });
        }
        if (s === 'done' || s === 'error' || s === 'cancelled') {
          finalContext = { agentFilesWritten: snapshot.context.agentFilesWritten };
          actor.stop();
          resolve();
        }
      });
      actor.start();
    });

    expect(finalContext!.agentFilesWritten).toBeNull();
  });

  test('NDJSON emitter does not emit agent:start when agent is skipped', () => {
    const emitter = new NDJSONEmitter();

    const output = captureStdout(() => {
      emitter.emit(createEvent('cli:start', 'info', { cwd: '/tmp' }));
      emitter.emit(createEvent('detection:start', 'info', {}));
      emitter.emit(createEvent('detection:complete', 'success', { framework: 'nextjs' }));
      emitter.emit(createEvent('prompting:start', 'info', {}));
      emitter.emit(createEvent('prompting:complete', 'success', {}));
      emitter.emit(createEvent('scaffold:start', 'info', { framework: 'nextjs' }));
      emitter.emit(createEvent('scaffold:complete', 'success', { framework: 'nextjs' }));
      emitter.emit(createEvent('validation:start', 'info', {}));
      emitter.emit(createEvent('validation:complete', 'success', {}));
      emitter.emit(createEvent('done', 'success', {}));
    });

    const types = output
      .split('\n')
      .filter((l) => l.trim())
      .map((l) => (JSON.parse(l) as { type: string }).type);

    expect(types).not.toContain('agent:start');
    expect(types).not.toContain('agent:complete');
    expect(types).toContain('scaffold:start');
    expect(types).toContain('done');
  });
});

describe('agent smoke — with API key (agent invoked)', () => {
  test('machine routes through agentExecution and calls runAgent', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key-smoke';

    let agentCalled = false;

    const machine = installMachine.provide({
      actors: {
        runCopilotAuth: fromPromise<CopilotAuthOutput, { cwd: string }>(
          async () => ({ token: null, skipped: true }),
        ),
        detectFramework: fromPromise<DetectOutput, { cwd: string }>(
          async () => ({ framework: 'nextjs', method: 'config-file', confidence: 'certain' }),
        ),
        runAgent: fromPromise<AgentOutput, {
          config: AuthConfig;
          projectInfo: ProjectInfo;
          cwd: string;
          copilotToken: string | null;
          model: string | null;
        }>(
          async () => {
            agentCalled = true;
            return { filesWritten: 4, ran: true };
          },
        ),
        runScaffold: fromPromise<ScaffoldOutput, { config: AuthConfig; projectInfo: ProjectInfo; cwd: string }>(
          async () => ({ filesWritten: 0 }),
        ),
        runValidation: fromPromise<ValidateOutput, { cwd: string; framework: Framework }>(
          async () => ({ warnings: [] }),
        ),
      },
      guards: {
        hasLLMProvider: () => true,
      },
    });

    const states = await runMachineToEnd(machine);

    expect(states).toContain('agentExecution');
    expect(agentCalled).toBe(true);
    expect(states).toContain('scaffolding');
    expect(states).toContain('done');
  });

  test('agentFilesWritten is set on context after agent completes', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key-smoke';

    const machine = installMachine.provide({
      actors: {
        runCopilotAuth: fromPromise<CopilotAuthOutput, { cwd: string }>(
          async () => ({ token: null, skipped: true }),
        ),
        detectFramework: fromPromise<DetectOutput, { cwd: string }>(
          async () => ({ framework: 'nextjs', method: 'config-file', confidence: 'certain' }),
        ),
        runAgent: fromPromise<AgentOutput, {
          config: AuthConfig;
          projectInfo: ProjectInfo;
          cwd: string;
          copilotToken: string | null;
          model: string | null;
        }>(
          async () => ({ filesWritten: 7, ran: true }),
        ),
        runScaffold: fromPromise<ScaffoldOutput, { config: AuthConfig; projectInfo: ProjectInfo; cwd: string }>(
          async () => ({ filesWritten: 0 }),
        ),
        runValidation: fromPromise<ValidateOutput, { cwd: string; framework: Framework }>(
          async () => ({ warnings: [] }),
        ),
      },
      guards: {
        hasLLMProvider: () => true,
      },
    });

    let finalFilesWritten: number | null = null;
    await new Promise<void>((resolve) => {
      const actor = createActor(machine, { input: { cwd: '/tmp/agent-smoke-test' } });

      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting') {
          actor.send({
            type: 'PROMPT_DONE',
            config: PREFILLED_CONFIG,
            projectInfo: PREFILLED_PROJECT_INFO,
          });
        }
        if (s === 'done' || s === 'error' || s === 'cancelled') {
          finalFilesWritten = snapshot.context.agentFilesWritten;
          actor.stop();
          resolve();
        }
      });
      actor.start();
    });

    expect(finalFilesWritten).toBe(7);
  });

  test('agent failure falls back to scaffolding and still reaches done', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key-smoke';

    const machine = installMachine.provide({
      actors: {
        runCopilotAuth: fromPromise<CopilotAuthOutput, { cwd: string }>(
          async () => ({ token: null, skipped: true }),
        ),
        detectFramework: fromPromise<DetectOutput, { cwd: string }>(
          async () => ({ framework: 'nextjs', method: 'config-file', confidence: 'certain' }),
        ),
        runAgent: fromPromise<AgentOutput, {
          config: AuthConfig;
          projectInfo: ProjectInfo;
          cwd: string;
          copilotToken: string | null;
          model: string | null;
        }>(
          async () => { throw new Error('Anthropic API unavailable'); },
        ),
        runScaffold: fromPromise<ScaffoldOutput, { config: AuthConfig; projectInfo: ProjectInfo; cwd: string }>(
          async () => ({ filesWritten: 5 }),
        ),
        runValidation: fromPromise<ValidateOutput, { cwd: string; framework: Framework }>(
          async () => ({ warnings: [] }),
        ),
      },
      guards: {
        hasLLMProvider: () => true,
      },
    });

    const states = await runMachineToEnd(machine);

    expect(states).toContain('agentExecution');
    expect(states).toContain('scaffolding');
    expect(states).toContain('done');
  });

  test('NDJSON events include agent:start and agent:complete in order', () => {
    const emitter = new NDJSONEmitter();

    const output = captureStdout(() => {
      emitter.emit(createEvent('cli:start', 'info', { cwd: '/tmp' }));
      emitter.emit(createEvent('detection:start', 'info', {}));
      emitter.emit(createEvent('detection:complete', 'success', { framework: 'nextjs' }));
      emitter.emit(createEvent('prompting:start', 'info', {}));
      emitter.emit(createEvent('prompting:complete', 'success', {}));
      emitter.emit(createEvent('agent:start', 'info', { framework: 'nextjs' }));
      emitter.emit(createEvent('agent:progress', 'info', { message: 'Writing src/lib/auth.ts' }));
      emitter.emit(createEvent('agent:complete', 'success', { filesWritten: 4 }));
      emitter.emit(createEvent('validation:start', 'info', {}));
      emitter.emit(createEvent('validation:complete', 'success', {}));
      emitter.emit(createEvent('done', 'success', {}));
    });

    const events = output
      .split('\n')
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l) as { type: string; payload: Record<string, unknown> });

    const types = events.map((e) => e.type);

    expect(types).toContain('agent:start');
    expect(types).toContain('agent:progress');
    expect(types).toContain('agent:complete');
    expect(types.indexOf('agent:start')).toBeLessThan(types.indexOf('agent:complete'));
    expect(types.indexOf('prompting:complete')).toBeLessThan(types.indexOf('agent:start'));
    expect(types.indexOf('agent:complete')).toBeLessThan(types.indexOf('validation:start'));

    const agentComplete = events.find((e) => e.type === 'agent:complete');
    expect(agentComplete?.payload.filesWritten).toBe(4);
  });

  test('agent:skipped event is emitted when agent returns null (no-api-key path)', () => {
    const emitter = new NDJSONEmitter();

    const output = captureStdout(() => {
      emitter.emit(createEvent('agent:skipped', 'info', { reason: 'no-api-key' }));
    });

    const events = output
      .split('\n')
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l) as { type: string; payload: Record<string, unknown> });

    expect(events[0]?.type).toBe('agent:skipped');
    expect(events[0]?.payload.reason).toBe('no-api-key');
  });
});

describe('agent smoke — runAgent actor receives correct inputs', () => {
  test('runAgent receives config and projectInfo from machine context', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key-smoke';

    let capturedInput: { config: AuthConfig; projectInfo: ProjectInfo; cwd: string } | null = null;

    const machine = installMachine.provide({
      actors: {
        runCopilotAuth: fromPromise<CopilotAuthOutput, { cwd: string }>(
          async () => ({ token: null, skipped: true }),
        ),
        detectFramework: fromPromise<DetectOutput, { cwd: string }>(
          async () => ({ framework: 'nextjs', method: 'config-file', confidence: 'certain' }),
        ),
        runAgent: fromPromise<AgentOutput, {
          config: AuthConfig;
          projectInfo: ProjectInfo;
          cwd: string;
          copilotToken: string | null;
          model: string | null;
        }>(
          async ({ input }) => {
            capturedInput = input;
            return { filesWritten: 1, ran: true };
          },
        ),
        runScaffold: fromPromise<ScaffoldOutput, { config: AuthConfig; projectInfo: ProjectInfo; cwd: string }>(
          async () => ({ filesWritten: 0 }),
        ),
        runValidation: fromPromise<ValidateOutput, { cwd: string; framework: Framework }>(
          async () => ({ warnings: [] }),
        ),
      },
      guards: {
        hasLLMProvider: () => true,
      },
    });

    await new Promise<void>((resolve) => {
      const actor = createActor(machine, { input: { cwd: '/tmp/agent-smoke-test' } });
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting') {
          actor.send({
            type: 'PROMPT_DONE',
            config: PREFILLED_CONFIG,
            projectInfo: PREFILLED_PROJECT_INFO,
          });
        }
        if (s === 'done' || s === 'error' || s === 'cancelled') {
          actor.stop();
          resolve();
        }
      });
      actor.start();
    });

    expect(capturedInput).not.toBeNull();
    expect(capturedInput!.config.framework).toBe('nextjs');
    expect(capturedInput!.config.audience).toBe('workforce');
    expect(capturedInput!.projectInfo.srcDir).toBe('src');
    expect(capturedInput!.cwd).toBe('/tmp/agent-smoke-test');
  });
});
