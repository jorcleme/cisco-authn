import { describe, expect, test, mock, beforeEach, afterEach } from 'bun:test';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { AgentLLMClient, LLMCompleteOptions, LLMCompleteResult } from '../src/llm/agent-llm-client.js';

let testDir = '';

beforeEach(() => {
  testDir = join(tmpdir(), `agent-runner-test-${Date.now()}`);
  mkdirSync(testDir, { recursive: true });
  writeFileSync(join(testDir, 'package.json'), JSON.stringify({ name: 'test-project', dependencies: { next: '^14.0.0' } }));
});

afterEach(() => {
  try { rmSync(testDir, { recursive: true, force: true }); } catch { /* ignore */ }
});

describe('resolveSafePath (via write_project_file behavior)', () => {
  test('returns null for paths outside project root', async () => {
    const { runAuthAgent } = await import('../src/agent-runner.js');

    const originalKey = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;

    const result = await runAuthAgent({
      config: { framework: 'nextjs', appType: 'web-app', provider: 'okta', audience: 'workforce', authFlow: 'auth-code-server' },
      projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'npm' },
      cwd: testDir,
    });

    expect(result).toBeNull();

    process.env.ANTHROPIC_API_KEY = originalKey;
  });

  test('returns null when ANTHROPIC_API_KEY is not set', async () => {
    const { runAuthAgent } = await import('../src/agent-runner.js');

    const saved = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;

    const result = await runAuthAgent({
      config: { framework: 'nextjs', appType: 'web-app', provider: 'okta', audience: 'workforce', authFlow: 'auth-code-server' },
      projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'npm' },
      cwd: testDir,
    });

    expect(result).toBeNull();
    if (saved !== undefined) process.env.ANTHROPIC_API_KEY = saved;
  });
});

describe('runAuthAgent — tool execution (mocked Anthropic)', () => {
  test('writes files via write_project_file tool and calls done', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key-mock';

    const fileContent = 'export const auth = {};';
    let callCount = 0;

    const mockCreate = mock(async () => {
      callCount++;

      if (callCount === 1) {
        return {
          stop_reason: 'tool_use',
          content: [
            {
              type: 'tool_use',
              id: 'tool_1',
              name: 'write_project_file',
              input: { path: 'src/lib/auth.ts', content: fileContent },
            },
          ],
        };
      }

      return {
        stop_reason: 'tool_use',
        content: [
          {
            type: 'tool_use',
            id: 'tool_2',
            name: 'done',
            input: { summary: 'Wrote auth.ts' },
          },
        ],
      };
    });

    mock.module('@anthropic-ai/sdk', () => ({
      default: class MockAnthropic {
        messages = { create: mockCreate };
      },
    }));

    const { runAuthAgent } = await import('../src/agent-runner.js');

    const progressMessages: string[] = [];
    const result = await runAuthAgent({
      config: { framework: 'nextjs', appType: 'web-app', provider: 'okta', audience: 'workforce', authFlow: 'auth-code-server' },
      projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'npm' },
      cwd: testDir,
      onProgress: (msg) => progressMessages.push(msg),
    });

    expect(result).not.toBeNull();
    expect(result!.ran).toBe(true);
    expect(result!.filesWritten).toBe(1);
    expect(progressMessages.some((m) => m.includes('auth.ts'))).toBe(true);

    delete process.env.ANTHROPIC_API_KEY;
  });

  test('reads files via read_project_file tool', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key-mock';
    mkdirSync(join(testDir, 'src'), { recursive: true });
    writeFileSync(join(testDir, 'src', 'existing.ts'), 'export const x = 1;');

    let readContent = '';
    let callCount = 0;

    const mockCreate = mock(async (params: { messages: Array<{ role: string; content: unknown }> }) => {
      callCount++;

      if (callCount === 1) {
        return {
          stop_reason: 'tool_use',
          content: [
            {
              type: 'tool_use',
              id: 'tool_1',
              name: 'read_project_file',
              input: { path: 'src/existing.ts' },
            },
          ],
        };
      }

      const lastMsg = params.messages[params.messages.length - 1];
      const toolResult = Array.isArray(lastMsg.content) ? lastMsg.content[0] : null;
      if (toolResult && typeof toolResult === 'object' && 'content' in toolResult) {
        readContent = toolResult.content as string;
      }

      return {
        stop_reason: 'tool_use',
        content: [
          { type: 'tool_use', id: 'tool_2', name: 'done', input: { summary: 'read done' } },
        ],
      };
    });

    mock.module('@anthropic-ai/sdk', () => ({
      default: class MockAnthropic {
        messages = { create: mockCreate };
      },
    }));

    const { runAuthAgent } = await import('../src/agent-runner.js');

    await runAuthAgent({
      config: { framework: 'nextjs', appType: 'web-app', provider: 'okta', audience: 'workforce', authFlow: 'auth-code-server' },
      projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'npm' },
      cwd: testDir,
    });

    expect(readContent).toContain('export const x = 1;');
    delete process.env.ANTHROPIC_API_KEY;
  });

  test('rejects path traversal in write_project_file', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key-mock';
    let callCount = 0;
    let traversalResult = '';

    const mockCreate = mock(async (params: { messages: Array<{ role: string; content: unknown }> }) => {
      callCount++;

      if (callCount === 1) {
        return {
          stop_reason: 'tool_use',
          content: [
            {
              type: 'tool_use',
              id: 'tool_1',
              name: 'write_project_file',
              input: { path: '../../../etc/malicious.sh', content: 'rm -rf /' },
            },
          ],
        };
      }

      const lastMsg = params.messages[params.messages.length - 1];
      const toolResult = Array.isArray(lastMsg.content) ? lastMsg.content[0] : null;
      if (toolResult && typeof toolResult === 'object' && 'content' in toolResult) {
        traversalResult = toolResult.content as string;
      }

      return {
        stop_reason: 'tool_use',
        content: [
          { type: 'tool_use', id: 'tool_2', name: 'done', input: { summary: 'done' } },
        ],
      };
    });

    mock.module('@anthropic-ai/sdk', () => ({
      default: class MockAnthropic {
        messages = { create: mockCreate };
      },
    }));

    const { runAuthAgent } = await import('../src/agent-runner.js');

    await runAuthAgent({
      config: { framework: 'nextjs', appType: 'web-app', provider: 'okta', audience: 'workforce', authFlow: 'auth-code-server' },
      projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'npm' },
      cwd: testDir,
    });

    expect(traversalResult).toContain('Error: path outside project root');
    delete process.env.ANTHROPIC_API_KEY;
  });

  test('returns null on Anthropic API network error', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key-mock';

    mock.module('@anthropic-ai/sdk', () => ({
      default: class MockAnthropic {
        messages = {
          create: mock(async () => { throw new Error('Network error'); }),
        };
      },
    }));

    const { runAuthAgent } = await import('../src/agent-runner.js');

    const result = await runAuthAgent({
      config: { framework: 'nextjs', appType: 'web-app', provider: 'okta', audience: 'workforce', authFlow: 'auth-code-server' },
      projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'npm' },
      cwd: testDir,
    });

    expect(result).toBeNull();
    delete process.env.ANTHROPIC_API_KEY;
  });

  test('lists directory files via list_project_files tool', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key-mock';
    mkdirSync(join(testDir, 'src', 'lib'), { recursive: true });
    writeFileSync(join(testDir, 'src', 'lib', 'a.ts'), '');
    writeFileSync(join(testDir, 'src', 'lib', 'b.ts'), '');

    let listResult = '';
    let callCount = 0;

    const mockCreate = mock(async (params: { messages: Array<{ role: string; content: unknown }> }) => {
      callCount++;

      if (callCount === 1) {
        return {
          stop_reason: 'tool_use',
          content: [
            {
              type: 'tool_use',
              id: 'tool_1',
              name: 'list_project_files',
              input: { directory: 'src/lib' },
            },
          ],
        };
      }

      const lastMsg = params.messages[params.messages.length - 1];
      const toolResult = Array.isArray(lastMsg.content) ? lastMsg.content[0] : null;
      if (toolResult && typeof toolResult === 'object' && 'content' in toolResult) {
        listResult = toolResult.content as string;
      }

      return {
        stop_reason: 'tool_use',
        content: [
          { type: 'tool_use', id: 'tool_2', name: 'done', input: { summary: 'done' } },
        ],
      };
    });

    mock.module('@anthropic-ai/sdk', () => ({
      default: class MockAnthropic {
        messages = { create: mockCreate };
      },
    }));

    const { runAuthAgent } = await import('../src/agent-runner.js');

    await runAuthAgent({
      config: { framework: 'nextjs', appType: 'web-app', provider: 'okta', audience: 'workforce', authFlow: 'auth-code-server' },
      projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'npm' },
      cwd: testDir,
    });

    expect(listResult).toContain('a.ts');
    expect(listResult).toContain('b.ts');
    delete process.env.ANTHROPIC_API_KEY;
  });
});

describe('runAuthAgent — model selection', () => {
  test('defaults to gpt-5.3-codex for github-copilot provider', async () => {
    const modelsUsed: string[] = [];

    const llmClient: AgentLLMClient = {
      providerName: 'github-copilot',
      complete: async (options: LLMCompleteOptions): Promise<LLMCompleteResult> => {
        modelsUsed.push(options.model);
        return {
          stop_reason: 'tool_use',
          content: [
            {
              type: 'tool_use',
              id: 'done_1',
              name: 'done',
              input: { summary: 'done' },
            },
          ],
        };
      },
    };

    const { runAuthAgent } = await import('../src/agent-runner.js');

    const result = await runAuthAgent({
      config: { framework: 'nextjs', appType: 'web-app', provider: 'okta', audience: 'workforce', authFlow: 'auth-code-server' },
      projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'npm' },
      cwd: testDir,
      llmClient,
    });

    expect(result).not.toBeNull();
    expect(modelsUsed[0]).toBe('gpt-5.3-codex');
  });

  test('uses explicit model override when provided', async () => {
    const modelsUsed: string[] = [];

    const llmClient: AgentLLMClient = {
      providerName: 'github-copilot',
      complete: async (options: LLMCompleteOptions): Promise<LLMCompleteResult> => {
        modelsUsed.push(options.model);
        return {
          stop_reason: 'tool_use',
          content: [
            {
              type: 'tool_use',
              id: 'done_1',
              name: 'done',
              input: { summary: 'done' },
            },
          ],
        };
      },
    };

    const { runAuthAgent } = await import('../src/agent-runner.js');

    const result = await runAuthAgent({
      config: { framework: 'nextjs', appType: 'web-app', provider: 'okta', audience: 'workforce', authFlow: 'auth-code-server' },
      projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'npm' },
      cwd: testDir,
      model: 'gpt-4o',
      llmClient,
    });

    expect(result).not.toBeNull();
    expect(modelsUsed[0]).toBe('gpt-4o');
  });
});
