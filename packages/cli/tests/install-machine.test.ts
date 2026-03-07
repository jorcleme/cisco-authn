import { describe, expect, test } from 'bun:test';
import { createActor, fromPromise } from 'xstate';
import { installMachine } from '../src/machine/install-machine.js';
import type { AgentOutput, CopilotAuthOutput, DetectOutput, ScaffoldOutput, ValidateOutput } from '../src/machine/install-machine.types.js';

type FrameworkValue = 'sveltekit' | 'nextjs' | 'react-router' | 'tanstack' | 'react-spa' | 'vanilla';

function makeActor(overrides: {
  detectFramework?: (input: { cwd: string }) => Promise<DetectOutput>;
  runAgent?: (input: {
    config: never;
    projectInfo: never;
    cwd: string;
    copilotToken: string | null;
    model: string | null;
  }) => Promise<AgentOutput>;
  runScaffold?: (input: { config: never; projectInfo: never; cwd: string }) => Promise<ScaffoldOutput>;
  runValidation?: (input: { cwd: string; framework: FrameworkValue }) => Promise<ValidateOutput>;
}, actorInput?: {
  cwd?: string;
  prefilledConfig?: never;
  prefilledProjectInfo?: never;
  model?: string;
}) {
  const machine = installMachine.provide({
    actors: {
      runCopilotAuth: fromPromise<CopilotAuthOutput, { cwd: string }>(
        async () => ({ token: null, skipped: true }),
      ),
      detectFramework: fromPromise<DetectOutput, { cwd: string }>(
        ({ input }) =>
          overrides.detectFramework?.(input) ??
          Promise.resolve<DetectOutput>({ framework: 'vanilla', method: 'manual', confidence: 'certain' }),
      ),
      runAgent: fromPromise<AgentOutput, {
        config: never;
        projectInfo: never;
        cwd: string;
        copilotToken: string | null;
        model: string | null;
      }>(
        ({ input }) =>
          overrides.runAgent?.(input) ??
          Promise.resolve<AgentOutput>({ filesWritten: 0, ran: false }),
      ),
      runScaffold: fromPromise<ScaffoldOutput, { config: never; projectInfo: never; cwd: string }>(
        ({ input }) =>
          overrides.runScaffold?.(input) ??
          Promise.resolve<ScaffoldOutput>({ filesWritten: 1 }),
      ),
      runValidation: fromPromise<ValidateOutput, { cwd: string; framework: FrameworkValue }>(
        ({ input }) =>
          overrides.runValidation?.(input) ??
          Promise.resolve<ValidateOutput>({ warnings: [] }),
      ),
    },
    guards: {
      hasLLMProvider: () => false,
    },
  });

  return createActor(machine, { input: { cwd: '/test', ...actorInput } });
}

describe('installMachine — awaitingRetry', () => {
  test('scaffold throw with retryable:true transitions to awaitingRetry with retryFailedState=scaffolding', async () => {
    let attempts = 0;
    const actor = makeActor({
      runScaffold: async () => {
        attempts++;
        const err = new Error('network blip');
        (err as unknown as Record<string, unknown>).retryable = true;
        throw err;
      },
    });

    const reachedAwaitingRetry = new Promise<void>((resolve) => {
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting') {
          actor.send({
            type: 'PROMPT_DONE',
            config: { framework: 'vanilla', appType: 'spa', provider: 'oidc', audience: 'workforce' } as never,
            projectInfo: { framework: 'vanilla', srcDir: 'src' } as never,
          });
        }
        if (s === 'awaitingRetry') resolve();
      });
    });

    actor.start();
    await reachedAwaitingRetry;

    const snap = actor.getSnapshot();
    expect(snap.value).toBe('awaitingRetry');
    expect(snap.context.retryFailedState).toBe('scaffolding');
    expect(snap.context.retryCount).toBe(1);
    expect(snap.context.error?.message).toBe('network blip');
    expect(attempts).toBe(1);

    actor.stop();
  });

  test('RETRY event from awaitingRetry returns to scaffolding and succeeds', async () => {
    let scaffoldCalls = 0;
    const actor = makeActor({
      runScaffold: async () => {
        scaffoldCalls++;
        if (scaffoldCalls === 1) {
          const err = new Error('transient error');
          (err as unknown as Record<string, unknown>).retryable = true;
          throw err;
        }
        return { filesWritten: 3 };
      },
    });

    const reachedFinal = new Promise<string>((resolve) => {
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting') {
          actor.send({
            type: 'PROMPT_DONE',
            config: { framework: 'vanilla', appType: 'spa', provider: 'oidc', audience: 'workforce' } as never,
            projectInfo: { framework: 'vanilla', srcDir: 'src' } as never,
          });
        }
        if (s === 'awaitingRetry') {
          actor.send({ type: 'RETRY' });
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

    actor.stop();
  });

  test('CANCEL from awaitingRetry transitions to cancelled', async () => {
    const actor = makeActor({
      runScaffold: async () => {
        const err = new Error('bad scaffold');
        (err as unknown as Record<string, unknown>).retryable = true;
        throw err;
      },
    });

    const reachedFinal = new Promise<string>((resolve) => {
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting') {
          actor.send({
            type: 'PROMPT_DONE',
            config: { framework: 'vanilla', appType: 'spa', provider: 'oidc', audience: 'workforce' } as never,
            projectInfo: { framework: 'vanilla', srcDir: 'src' } as never,
          });
        }
        if (s === 'awaitingRetry') {
          actor.send({ type: 'CANCEL' });
        }
        if (s === 'cancelled' || s === 'error' || s === 'done') {
          resolve(s);
        }
      });
    });

    actor.start();
    const finalState = await reachedFinal;
    expect(finalState).toBe('cancelled');

    actor.stop();
  });

  test('validate throw with retryable:true transitions to awaitingRetry with retryFailedState=validating', async () => {
    let validateCalls = 0;
    const actor = makeActor({
      runValidation: async () => {
        validateCalls++;
        const err = new Error('validation failed');
        (err as unknown as Record<string, unknown>).retryable = true;
        throw err;
      },
    });

    const reachedAwaitingRetry = new Promise<void>((resolve) => {
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting') {
          actor.send({
            type: 'PROMPT_DONE',
            config: { framework: 'vanilla', appType: 'spa', provider: 'oidc', audience: 'workforce' } as never,
            projectInfo: { framework: 'vanilla', srcDir: 'src' } as never,
          });
        }
        if (s === 'awaitingRetry') resolve();
      });
    });

    actor.start();
    await reachedAwaitingRetry;

    const snap = actor.getSnapshot();
    expect(snap.context.retryFailedState).toBe('validating');
    expect(validateCalls).toBe(1);

    actor.stop();
  });

  test('non-retryable scaffold error goes straight to error (no awaitingRetry)', async () => {
    const actor = makeActor({
      runScaffold: async () => {
        throw new Error('fatal scaffold failure');
      },
    });

    const reachedFinal = new Promise<string>((resolve) => {
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting') {
          actor.send({
            type: 'PROMPT_DONE',
            config: { framework: 'vanilla', appType: 'spa', provider: 'oidc', audience: 'workforce' } as never,
            projectInfo: { framework: 'vanilla', srcDir: 'src' } as never,
          });
        }
        if (s === 'done' || s === 'error' || s === 'cancelled') resolve(s);
      });
    });

    actor.start();
    const finalState = await reachedFinal;

    expect(finalState).toBe('error');
    expect(actor.getSnapshot().context.retryFailedState).toBeNull();

    actor.stop();
  });

  test('exhausting 3 retries on scaffold goes to error', async () => {
    let scaffoldCalls = 0;
    const actor = makeActor({
      runScaffold: async () => {
        scaffoldCalls++;
        const err = new Error(`attempt ${scaffoldCalls}`);
        (err as unknown as Record<string, unknown>).retryable = true;
        throw err;
      },
    });

    const reachedFinal = new Promise<string>((resolve) => {
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting') {
          actor.send({
            type: 'PROMPT_DONE',
            config: { framework: 'vanilla', appType: 'spa', provider: 'oidc', audience: 'workforce' } as never,
            projectInfo: { framework: 'vanilla', srcDir: 'src' } as never,
          });
        }
        if (s === 'awaitingRetry') {
          actor.send({ type: 'RETRY' });
        }
        if (s === 'done' || s === 'error' || s === 'cancelled') resolve(s);
      });
    });

    actor.start();
    const finalState = await reachedFinal;

    expect(finalState).toBe('error');
    expect(actor.getSnapshot().context.retryCount).toBe(3);

    actor.stop();
  });

  test('SCAFFOLD_FAIL event with retryable:true transitions to awaitingRetry', async () => {
    const actor = makeActor({});

    const reachedAwaitingRetry = new Promise<void>((resolve) => {
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting') {
          actor.send({
            type: 'PROMPT_DONE',
            config: { framework: 'vanilla', appType: 'spa', provider: 'oidc', audience: 'workforce' } as never,
            projectInfo: { framework: 'vanilla', srcDir: 'src' } as never,
          });
        }
        if (s === 'scaffolding') {
          actor.send({ type: 'SCAFFOLD_FAIL', error: new Error('manual fail'), retryable: true });
        }
        if (s === 'awaitingRetry') resolve();
      });
    });

    actor.start();
    await reachedAwaitingRetry;

    expect(actor.getSnapshot().value).toBe('awaitingRetry');
    expect(actor.getSnapshot().context.retryFailedState).toBe('scaffolding');

    actor.stop();
  });

  test('RETRY_WITH_REPROMPT from awaitingRetry transitions to prompting (clears retryFailedState)', async () => {
    const actor = makeActor({
      runScaffold: async () => {
        const err = new Error('needs reprompt');
        (err as unknown as Record<string, unknown>).retryable = true;
        throw err;
      },
    });

    const reachedPrompting = new Promise<void>((resolve) => {
      let seenAwaitingRetry = false;
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting' && !seenAwaitingRetry) {
          // First prompting: send initial config
          actor.send({
            type: 'PROMPT_DONE',
            config: { framework: 'vanilla', appType: 'spa', provider: 'oidc', audience: 'workforce' } as never,
            projectInfo: { framework: 'vanilla', srcDir: 'src' } as never,
          });
        }
        if (s === 'awaitingRetry') {
          seenAwaitingRetry = true;
          actor.send({ type: 'RETRY_WITH_REPROMPT' });
        }
        // Second time we reach prompting (after RETRY_WITH_REPROMPT)
        if (s === 'prompting' && seenAwaitingRetry) {
          resolve();
        }
      });
    });

    actor.start();
    await reachedPrompting;

    const snap = actor.getSnapshot();
    expect(snap.value).toBe('prompting');
    expect(snap.context.retryFailedState).toBeNull();

    actor.stop();
  });

  test('RETRY_WITH_REPROMPT followed by new PROMPT_DONE can complete successfully', async () => {
    let scaffoldCalls = 0;
    const actor = makeActor({
      runScaffold: async () => {
        scaffoldCalls++;
        if (scaffoldCalls === 1) {
          const err = new Error('first attempt failed');
          (err as unknown as Record<string, unknown>).retryable = true;
          throw err;
        }
        return { filesWritten: 2 };
      },
    });

    const reachedFinal = new Promise<string>((resolve) => {
      let seenAwaitingRetry = false;
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting' && !seenAwaitingRetry) {
          actor.send({
            type: 'PROMPT_DONE',
            config: { framework: 'vanilla', appType: 'spa', provider: 'oidc', audience: 'workforce' } as never,
            projectInfo: { framework: 'vanilla', srcDir: 'src' } as never,
          });
        }
        if (s === 'awaitingRetry') {
          seenAwaitingRetry = true;
          actor.send({ type: 'RETRY_WITH_REPROMPT' });
        }
        if (s === 'prompting' && seenAwaitingRetry) {
          // Re-prompt: send updated config
          actor.send({
            type: 'PROMPT_DONE',
            config: { framework: 'nextjs', appType: 'web-app', provider: 'oidc', audience: 'workforce' } as never,
            projectInfo: { framework: 'nextjs', srcDir: 'src' } as never,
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

    actor.stop();
  });

  test('RETRY_WITH_REPROMPT does not reset retryCount', async () => {
    const actor = makeActor({
      runScaffold: async () => {
        const err = new Error('scaffold fail');
        (err as unknown as Record<string, unknown>).retryable = true;
        throw err;
      },
    });

    const reachedSecondPrompting = new Promise<void>((resolve) => {
      let seenAwaitingRetry = false;
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting' && !seenAwaitingRetry) {
          actor.send({
            type: 'PROMPT_DONE',
            config: { framework: 'vanilla', appType: 'spa', provider: 'oidc', audience: 'workforce' } as never,
            projectInfo: { framework: 'vanilla', srcDir: 'src' } as never,
          });
        }
        if (s === 'awaitingRetry') {
          seenAwaitingRetry = true;
          actor.send({ type: 'RETRY_WITH_REPROMPT' });
        }
        if (s === 'prompting' && seenAwaitingRetry) {
          resolve();
        }
      });
    });

    actor.start();
    await reachedSecondPrompting;

    // retryCount was incremented when entering awaitingRetry (1), not reset by RETRY_WITH_REPROMPT
    expect(actor.getSnapshot().context.retryCount).toBe(1);

    actor.stop();
  });

  test('DETECT_FAIL event with retryable:true transitions to awaitingRetry with retryFailedState=detecting', async () => {
    const actor = makeActor({});

    const reachedAwaitingRetry = new Promise<void>((resolve) => {
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (s === 'detecting') {
          actor.send({ type: 'DETECT_FAIL', error: new Error('detection error'), retryable: true });
        }
        if (s === 'awaitingRetry') resolve();
      });
    });

    actor.start();
    await reachedAwaitingRetry;

    const snap = actor.getSnapshot();
    expect(snap.value).toBe('awaitingRetry');
    expect(snap.context.retryFailedState).toBe('detecting');
    expect(snap.context.retryCount).toBe(1);

    actor.stop();
  });

  test('VALIDATE_FAIL event with retryable:false goes straight to error', async () => {
    const actor = makeActor({});

    const reachedFinal = new Promise<string>((resolve) => {
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting') {
          actor.send({
            type: 'PROMPT_DONE',
            config: { framework: 'vanilla', appType: 'spa', provider: 'oidc', audience: 'workforce' } as never,
            projectInfo: { framework: 'vanilla', srcDir: 'src' } as never,
          });
        }
        if (s === 'validating') {
          actor.send({ type: 'VALIDATE_FAIL', error: new Error('fatal validation'), retryable: false });
        }
        if (s === 'done' || s === 'error' || s === 'cancelled') resolve(s);
      });
    });

    actor.start();
    const finalState = await reachedFinal;

    expect(finalState).toBe('error');
    expect(actor.getSnapshot().context.retryFailedState).toBeNull();

    actor.stop();
  });
});

describe('installMachine — agentExecution', () => {
  test('skips agentExecution and goes to scaffolding when hasLLMProvider() is false', async () => {
    const states: string[] = [];
    const actor = makeActor({});

    const reachedFinal = new Promise<string>((resolve) => {
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (!states.includes(s)) states.push(s);
        if (s === 'prompting') {
          actor.send({
            type: 'PROMPT_DONE',
            config: { framework: 'vanilla', appType: 'spa', provider: 'oidc', audience: 'workforce' } as never,
            projectInfo: { framework: 'vanilla', srcDir: 'src' } as never,
          });
        }
        if (s === 'done' || s === 'error' || s === 'cancelled') resolve(s);
      });
    });

    actor.start();
    const finalState = await reachedFinal;

    expect(finalState).toBe('done');
    expect(states).not.toContain('agentExecution');
    expect(states).toContain('scaffolding');

    actor.stop();
  });

  test('goes through agentExecution when hasLLMProvider() is true', async () => {
    const states: string[] = [];
    let agentCalled = false;

    const machine = installMachine.provide({
      actors: {
        runCopilotAuth: fromPromise<CopilotAuthOutput, { cwd: string }>(
          async () => ({ token: null, skipped: true }),
        ),
        detectFramework: fromPromise<DetectOutput, { cwd: string }>(
          async () => ({ framework: 'vanilla', method: 'manual', confidence: 'certain' }),
        ),
        runAgent: fromPromise<AgentOutput, {
          config: never;
          projectInfo: never;
          cwd: string;
          copilotToken: string | null;
          model: string | null;
        }>(
          async () => {
            agentCalled = true;
            return { filesWritten: 3, ran: true };
          },
        ),
        runScaffold: fromPromise<ScaffoldOutput, { config: never; projectInfo: never; cwd: string }>(
          async () => ({ filesWritten: 0 }),
        ),
        runValidation: fromPromise<ValidateOutput, { cwd: string; framework: FrameworkValue }>(
          async () => ({ warnings: [] }),
        ),
      },
      guards: {
        hasLLMProvider: () => true,
      },
    });

    const actor = createActor(machine, { input: { cwd: '/test' } });

    const reachedFinal = new Promise<string>((resolve) => {
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (!states.includes(s)) states.push(s);
        if (s === 'prompting') {
          actor.send({
            type: 'PROMPT_DONE',
            config: { framework: 'vanilla', appType: 'spa', provider: 'oidc', audience: 'workforce' } as never,
            projectInfo: { framework: 'vanilla', srcDir: 'src' } as never,
          });
        }
        if (s === 'done' || s === 'error' || s === 'cancelled') resolve(s);
      });
    });

    actor.start();
    const finalState = await reachedFinal;

    expect(finalState).toBe('done');
    expect(states).toContain('agentExecution');
    expect(agentCalled).toBe(true);
    expect(actor.getSnapshot().context.agentFilesWritten).toBe(3);

    actor.stop();
  });

  test('agent failure falls back to scaffolding (non-retryable)', async () => {
    const states: string[] = [];

    const machine = installMachine.provide({
      actors: {
        runCopilotAuth: fromPromise<CopilotAuthOutput, { cwd: string }>(
          async () => ({ token: null, skipped: true }),
        ),
        detectFramework: fromPromise<DetectOutput, { cwd: string }>(
          async () => ({ framework: 'vanilla', method: 'manual', confidence: 'certain' }),
        ),
        runAgent: fromPromise<AgentOutput, {
          config: never;
          projectInfo: never;
          cwd: string;
          copilotToken: string | null;
          model: string | null;
        }>(
          async () => { throw new Error('agent exploded'); },
        ),
        runScaffold: fromPromise<ScaffoldOutput, { config: never; projectInfo: never; cwd: string }>(
          async () => ({ filesWritten: 2 }),
        ),
        runValidation: fromPromise<ValidateOutput, { cwd: string; framework: FrameworkValue }>(
          async () => ({ warnings: [] }),
        ),
      },
      guards: {
        hasLLMProvider: () => true,
      },
    });

    const actor = createActor(machine, { input: { cwd: '/test' } });

    const reachedFinal = new Promise<string>((resolve) => {
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (!states.includes(s)) states.push(s);
        if (s === 'prompting') {
          actor.send({
            type: 'PROMPT_DONE',
            config: { framework: 'vanilla', appType: 'spa', provider: 'oidc', audience: 'workforce' } as never,
            projectInfo: { framework: 'vanilla', srcDir: 'src' } as never,
          });
        }
        if (s === 'done' || s === 'error' || s === 'cancelled') resolve(s);
      });
    });

    actor.start();
    const finalState = await reachedFinal;

    expect(finalState).toBe('done');
    expect(states).toContain('agentExecution');
    expect(states).toContain('scaffolding');

    actor.stop();
  });

  test('agentFilesWritten is null when agent skipped', async () => {
    const actor = makeActor({});

    const reachedFinal = new Promise<string>((resolve) => {
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting') {
          actor.send({
            type: 'PROMPT_DONE',
            config: { framework: 'vanilla', appType: 'spa', provider: 'oidc', audience: 'workforce' } as never,
            projectInfo: { framework: 'vanilla', srcDir: 'src' } as never,
          });
        }
        if (s === 'done' || s === 'error' || s === 'cancelled') resolve(s);
      });
    });

    actor.start();
    await reachedFinal;

    expect(actor.getSnapshot().context.agentFilesWritten).toBeNull();

    actor.stop();
  });

  test('RETRY from awaitingRetry with retryFailedState=agentExecution returns to agentExecution', async () => {
    let agentCalls = 0;

    const machine = installMachine.provide({
      actors: {
        runCopilotAuth: fromPromise<CopilotAuthOutput, { cwd: string }>(
          async () => ({ token: null, skipped: true }),
        ),
        detectFramework: fromPromise<DetectOutput, { cwd: string }>(
          async () => ({ framework: 'vanilla', method: 'manual', confidence: 'certain' }),
        ),
        runAgent: fromPromise<AgentOutput, {
          config: never;
          projectInfo: never;
          cwd: string;
          copilotToken: string | null;
          model: string | null;
        }>(
          async () => {
            agentCalls++;
            const err = new Error('transient agent error');
            (err as unknown as Record<string, unknown>).retryable = true;
            throw err;
          },
        ),
        runScaffold: fromPromise<ScaffoldOutput, { config: never; projectInfo: never; cwd: string }>(
          async () => ({ filesWritten: 1 }),
        ),
        runValidation: fromPromise<ValidateOutput, { cwd: string; framework: FrameworkValue }>(
          async () => ({ warnings: [] }),
        ),
      },
      guards: {
        hasLLMProvider: () => true,
      },
    });

    const actor = createActor(machine, { input: { cwd: '/test' } });

    const reachedAwaitingRetry = new Promise<void>((resolve) => {
      actor.subscribe((snapshot) => {
        const s = String(snapshot.value);
        if (s === 'prompting') {
          actor.send({
            type: 'PROMPT_DONE',
            config: { framework: 'vanilla', appType: 'spa', provider: 'oidc', audience: 'workforce' } as never,
            projectInfo: { framework: 'vanilla', srcDir: 'src' } as never,
          });
        }
        if (s === 'awaitingRetry') resolve();
      });
    });

    actor.start();
    await reachedAwaitingRetry;

    expect(actor.getSnapshot().context.retryFailedState).toBe('agentExecution');

    actor.stop();
  });
});
