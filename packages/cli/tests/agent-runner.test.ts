import { describe, expect, test, beforeEach, afterEach } from 'bun:test';
import {
  mkdirSync,
  writeFileSync,
  rmSync,
  existsSync,
  readFileSync
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type {
  AgentLLMClient,
  LLMCompleteOptions,
  LLMCompleteResult
} from '../src/llm/agent-llm-client.js';

let testDir = '';

beforeEach(() => {
  testDir = join(tmpdir(), `agent-runner-test-${Date.now()}`);
  mkdirSync(testDir, { recursive: true });
  writeFileSync(
    join(testDir, 'package.json'),
    JSON.stringify({ name: 'test-project', dependencies: { next: '^16.0.0' } })
  );
});

afterEach(() => {
  try {
    rmSync(testDir, { recursive: true, force: true });
  } catch {}
});

function createToolUseClient(
  responder: (options: LLMCompleteOptions) => Promise<LLMCompleteResult>
): AgentLLMClient {
  return {
    providerName: 'github-copilot',
    complete: responder
  };
}

describe('runAuthAgent', () => {
  test('returns null when no llmClient is provided', async () => {
    const { runAuthAgent } = await import('../src/agent-runner.js');

    const result = await runAuthAgent({
      config: {
        framework: 'nextjs',
        appType: 'web-app',
        provider: 'okta',
        audience: 'workforce',
        authFlow: 'auth-code-server'
      },
      projectInfo: {
        framework: 'nextjs',
        srcDir: 'src',
        packageManager: 'npm'
      },
      cwd: testDir
    });

    expect(result).toBeNull();
  });

  test('writes files via write_project_file tool and calls done', async () => {
    const fileContent = 'export const auth = {};';
    let callCount = 0;
    const llmClient = createToolUseClient(async () => {
      callCount++;
      if (callCount === 1) {
        return {
          stop_reason: 'tool_use',
          content: [
            {
              type: 'tool_use',
              id: 'tool_1',
              name: 'write_project_file',
              input: { path: 'src/lib/auth.ts', content: fileContent }
            }
          ]
        };
      }
      return {
        stop_reason: 'tool_use',
        content: [
          {
            type: 'tool_use',
            id: 'tool_2',
            name: 'done',
            input: { summary: 'Wrote auth.ts' }
          }
        ]
      };
    });

    const { runAuthAgent } = await import('../src/agent-runner.js');
    const progressMessages: string[] = [];

    const result = await runAuthAgent({
      config: {
        framework: 'nextjs',
        appType: 'web-app',
        provider: 'okta',
        audience: 'workforce',
        authFlow: 'auth-code-server'
      },
      projectInfo: {
        framework: 'nextjs',
        srcDir: 'src',
        packageManager: 'npm'
      },
      cwd: testDir,
      llmClient,
      onProgress: (msg) => progressMessages.push(msg)
    });

    expect(result).not.toBeNull();
    expect(result!.ran).toBe(true);
    expect(result!.filesWritten).toBe(1);
    expect(existsSync(join(testDir, 'src', 'lib', 'auth.ts'))).toBe(true);
    expect(readFileSync(join(testDir, 'src', 'lib', 'auth.ts'), 'utf8')).toBe(
      fileContent
    );
    expect(progressMessages.some((m) => m.includes('auth.ts'))).toBe(true);
  });

  test('reads files via read_project_file tool', async () => {
    mkdirSync(join(testDir, 'src'), { recursive: true });
    writeFileSync(join(testDir, 'src', 'existing.ts'), 'export const x = 1;');

    let readContent = '';
    let callCount = 0;
    const llmClient = createToolUseClient(async (params) => {
      callCount++;
      if (callCount === 1) {
        return {
          stop_reason: 'tool_use',
          content: [
            {
              type: 'tool_use',
              id: 'tool_1',
              name: 'read_project_file',
              input: { path: 'src/existing.ts' }
            }
          ]
        };
      }

      const lastMsg = params.messages[params.messages.length - 1];
      const toolResult = Array.isArray(lastMsg?.content)
        ? lastMsg.content[0]
        : null;
      if (
        toolResult &&
        typeof toolResult === 'object' &&
        'content' in toolResult
      ) {
        readContent = String(toolResult.content);
      }

      return {
        stop_reason: 'tool_use',
        content: [
          {
            type: 'tool_use',
            id: 'tool_2',
            name: 'done',
            input: { summary: 'done' }
          }
        ]
      };
    });

    const { runAuthAgent } = await import('../src/agent-runner.js');

    await runAuthAgent({
      config: {
        framework: 'nextjs',
        appType: 'web-app',
        provider: 'okta',
        audience: 'workforce',
        authFlow: 'auth-code-server'
      },
      projectInfo: {
        framework: 'nextjs',
        srcDir: 'src',
        packageManager: 'npm'
      },
      cwd: testDir,
      llmClient
    });

    expect(readContent).toContain('export const x = 1;');
  });

  test('rejects path traversal in write_project_file', async () => {
    let traversalResult = '';
    let callCount = 0;
    const llmClient = createToolUseClient(async (params) => {
      callCount++;
      if (callCount === 1) {
        return {
          stop_reason: 'tool_use',
          content: [
            {
              type: 'tool_use',
              id: 'tool_1',
              name: 'write_project_file',
              input: { path: '../../../etc/malicious.sh', content: 'rm -rf /' }
            }
          ]
        };
      }

      const lastMsg = params.messages[params.messages.length - 1];
      const toolResult = Array.isArray(lastMsg?.content)
        ? lastMsg.content[0]
        : null;
      if (
        toolResult &&
        typeof toolResult === 'object' &&
        'content' in toolResult
      ) {
        traversalResult = String(toolResult.content);
      }

      return {
        stop_reason: 'tool_use',
        content: [
          {
            type: 'tool_use',
            id: 'tool_2',
            name: 'done',
            input: { summary: 'done' }
          }
        ]
      };
    });

    const { runAuthAgent } = await import('../src/agent-runner.js');

    await runAuthAgent({
      config: {
        framework: 'nextjs',
        appType: 'web-app',
        provider: 'okta',
        audience: 'workforce',
        authFlow: 'auth-code-server'
      },
      projectInfo: {
        framework: 'nextjs',
        srcDir: 'src',
        packageManager: 'npm'
      },
      cwd: testDir,
      llmClient
    });

    expect(traversalResult).toContain('Error: path outside project root');
  });

  test('lists directory files via list_project_files tool', async () => {
    mkdirSync(join(testDir, 'src', 'lib'), { recursive: true });
    writeFileSync(join(testDir, 'src', 'lib', 'a.ts'), '');
    writeFileSync(join(testDir, 'src', 'lib', 'b.ts'), '');

    let listResult = '';
    let callCount = 0;
    const llmClient = createToolUseClient(async (params) => {
      callCount++;
      if (callCount === 1) {
        return {
          stop_reason: 'tool_use',
          content: [
            {
              type: 'tool_use',
              id: 'tool_1',
              name: 'list_project_files',
              input: { directory: 'src/lib' }
            }
          ]
        };
      }

      const lastMsg = params.messages[params.messages.length - 1];
      const toolResult = Array.isArray(lastMsg?.content)
        ? lastMsg.content[0]
        : null;
      if (
        toolResult &&
        typeof toolResult === 'object' &&
        'content' in toolResult
      ) {
        listResult = String(toolResult.content);
      }

      return {
        stop_reason: 'tool_use',
        content: [
          {
            type: 'tool_use',
            id: 'tool_2',
            name: 'done',
            input: { summary: 'done' }
          }
        ]
      };
    });

    const { runAuthAgent } = await import('../src/agent-runner.js');

    await runAuthAgent({
      config: {
        framework: 'nextjs',
        appType: 'web-app',
        provider: 'okta',
        audience: 'workforce',
        authFlow: 'auth-code-server'
      },
      projectInfo: {
        framework: 'nextjs',
        srcDir: 'src',
        packageManager: 'npm'
      },
      cwd: testDir,
      llmClient
    });

    expect(listResult).toContain('a.ts');
    expect(listResult).toContain('b.ts');
  });

  test('defaults to gpt-5.3-codex for github-copilot provider', async () => {
    const modelsUsed: string[] = [];
    const llmClient = createToolUseClient(async (options) => {
      modelsUsed.push(options.model);
      return {
        stop_reason: 'tool_use',
        content: [
          {
            type: 'tool_use',
            id: 'done_1',
            name: 'done',
            input: { summary: 'done' }
          }
        ]
      };
    });

    const { runAuthAgent } = await import('../src/agent-runner.js');
    const result = await runAuthAgent({
      config: {
        framework: 'nextjs',
        appType: 'web-app',
        provider: 'okta',
        audience: 'workforce',
        authFlow: 'auth-code-server'
      },
      projectInfo: {
        framework: 'nextjs',
        srcDir: 'src',
        packageManager: 'npm'
      },
      cwd: testDir,
      llmClient
    });

    expect(result).not.toBeNull();
    expect(modelsUsed[0]).toBe('gpt-5.3-codex');
  });

  test('uses explicit model override when provided', async () => {
    const modelsUsed: string[] = [];
    const llmClient = createToolUseClient(async (options) => {
      modelsUsed.push(options.model);
      return {
        stop_reason: 'tool_use',
        content: [
          {
            type: 'tool_use',
            id: 'done_1',
            name: 'done',
            input: { summary: 'done' }
          }
        ]
      };
    });

    const { runAuthAgent } = await import('../src/agent-runner.js');
    const result = await runAuthAgent({
      config: {
        framework: 'nextjs',
        appType: 'web-app',
        provider: 'okta',
        audience: 'workforce',
        authFlow: 'auth-code-server'
      },
      projectInfo: {
        framework: 'nextjs',
        srcDir: 'src',
        packageManager: 'npm'
      },
      cwd: testDir,
      model: 'gpt-4o',
      llmClient
    });

    expect(result).not.toBeNull();
    expect(modelsUsed[0]).toBe('gpt-4o');
  });
});
