import { existsSync, readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, relative, dirname } from 'node:path';
import type { AgentLLMClient, LLMMessage, LLMTool, ContentBlock, LLMCompleteResult } from './llm/agent-llm-client.js';
import { AnthropicProvider } from './llm/providers/anthropic-provider.js';
import type { AuthConfig, ProjectInfo } from './types.js';
import { buildProjectSnapshot } from './detect-agent.js';
import type { AgentOutput } from './machine/install-machine.types.js';

const MAX_ITERATIONS = 25;
const MAX_FILE_BYTES = 64 * 1024;

export type AgentProgressCallback = (message: string) => void;

export interface AgentRunInput {
  config: AuthConfig;
  projectInfo: ProjectInfo;
  cwd: string;
  model?: string | null;
  llmClient?: AgentLLMClient;
  onProgress?: AgentProgressCallback;
}

function resolveSafePath(cwd: string, relPath: string): string | null {
  const abs = resolve(cwd, relPath);
  if (!abs.startsWith(resolve(cwd) + '/') && abs !== resolve(cwd)) return null;
  return abs;
}

function buildSystemPrompt(config: AuthConfig, projectInfo: ProjectInfo): string {
  return `You are an authentication scaffolding agent for Cisco projects. Your job is to write auth integration files tailored to the user's specific project structure.

Framework: ${config.framework}
App type: ${config.appType}
Auth flow: ${config.authFlow}
Provider: ${config.provider}
Audience: ${config.audience}
Source directory: ${projectInfo.srcDir}

Rules you MUST follow:
1. Read existing files before writing — adapt to the project's conventions (imports, exports, naming).
2. Never hardcode credentials. Use environment variable references only (e.g. process.env.CISCO_CLIENT_ID).
3. Write files relative to the project root (e.g. "${projectInfo.srcDir}/lib/auth.ts").
4. Only write files inside the project directory. Never traverse outside with "../".
5. Keep your changes minimal and focused — only add what is necessary for auth.
6. When done writing files, call the done tool.

Environment variables the generated code should reference:
- CISCO_CLIENT_ID
- CISCO_CLIENT_SECRET
- CISCO_DISCOVERY_URL
- CISCO_CALLBACK_PATH (default: /auth/callback)
- CISCO_LOGOUT_PATH (default: /auth/logout)`;
}

function buildUserMessage(config: AuthConfig, projectInfo: ProjectInfo, cwd: string): string {
  let snapshot;
  try {
    snapshot = buildProjectSnapshot(cwd);
  } catch {
    snapshot = { configFiles: [], keyDependencies: [], fileTree: [], packageJson: {} };
  }

  return `Please scaffold Cisco auth files for this project.

Config files: ${snapshot.configFiles.length > 0 ? snapshot.configFiles.join(', ') : 'none'}
Key dependencies: ${snapshot.keyDependencies.length > 0 ? snapshot.keyDependencies.join(', ') : 'none'}
Source directory: ${projectInfo.srcDir}

File tree:
${snapshot.fileTree.slice(0, 50).join('\n')}

Auth configuration:
- Framework: ${config.framework}
- App type: ${config.appType}
- Auth flow: ${config.authFlow}
- Provider: ${config.provider}
- Audience: ${config.audience}

Start by reading a few key existing files (package.json, any existing auth files) to understand the project conventions, then write the appropriate auth integration files.`;
}

const AGENT_TOOLS: LLMTool[] = [
  {
    name: 'read_project_file',
    description: 'Read a file from the project directory.',
    input_schema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path from project root (e.g. src/lib/auth.ts)' },
      },
      required: ['path'],
    },
  },
  {
    name: 'write_project_file',
    description: 'Write or overwrite a file in the project directory.',
    input_schema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path from project root' },
        content: { type: 'string', description: 'File content to write' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'list_project_files',
    description: 'List files in a directory within the project.',
    input_schema: {
      type: 'object',
      properties: {
        directory: { type: 'string', description: 'Relative directory path from project root (e.g. src/lib)' },
      },
      required: ['directory'],
    },
  },
  {
    name: 'done',
    description: 'Signal that you have finished writing auth files.',
    input_schema: {
      type: 'object',
      properties: {
        summary: { type: 'string', description: 'Brief summary of what was written' },
      },
      required: ['summary'],
    },
  },
];

export async function runAuthAgent(input: AgentRunInput): Promise<AgentOutput | null> {
  const { config, projectInfo, cwd, onProgress } = input;

  let llmClient = input.llmClient;
  if (!llmClient) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) return null;
    llmClient = new AnthropicProvider(apiKey);
  }

  const messages: LLMMessage[] = [
    {
      role: 'user',
      content: buildUserMessage(config, projectInfo, cwd),
    },
  ];

  let filesWritten = 0;
  let iterations = 0;

  const defaultModel = llmClient.providerName === 'anthropic' ? 'claude-haiku-4-5' : 'gpt-5.3-codex';
  const fallbackModel = llmClient.providerName === 'anthropic' ? 'claude-haiku-4-5' : 'gpt-4o';
  let model = input.model ?? defaultModel;

  try {
    while (iterations < MAX_ITERATIONS) {
      iterations++;

      let response: LLMCompleteResult;
      try {
        response = await llmClient.complete({
          model,
          max_tokens: 4096,
          system: buildSystemPrompt(config, projectInfo),
          tools: AGENT_TOOLS,
          messages,
        });
      } catch (error) {
        if (
          llmClient.providerName === 'github-copilot' &&
          model === defaultModel &&
          fallbackModel !== defaultModel &&
          error instanceof Error &&
          /unsupported_api_for_model|not accessible via the \/chat\/completions endpoint|model .* not supported/i.test(error.message)
        ) {
          model = fallbackModel;
          response = await llmClient.complete({
            model,
            max_tokens: 4096,
            system: buildSystemPrompt(config, projectInfo),
            tools: AGENT_TOOLS,
            messages,
          });
        } else {
          throw error;
        }
      }

      messages.push({ role: 'assistant', content: response.content });

      if (response.stop_reason === 'end_turn') break;
      if (response.stop_reason !== 'tool_use') break;

      const toolResults: ContentBlock[] = [];

      for (const block of response.content) {
        if (block.type !== 'tool_use') continue;

        const toolInput = block.input as Record<string, string>;

        if (block.name === 'done') {
          onProgress?.(toolInput.summary ?? 'Auth files ready');
          messages.push({ role: 'user', content: toolResults });
          return { filesWritten, ran: true };
        }

        if (block.name === 'read_project_file') {
          const safePath = resolveSafePath(cwd, toolInput.path);
          if (!safePath) {
            toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: 'Error: path outside project root' });
            continue;
          }
          if (!existsSync(safePath)) {
            toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: 'Error: file not found' });
            continue;
          }
          try {
            const content = readFileSync(safePath, 'utf8');
            toolResults.push({
              type: 'tool_result',
              tool_use_id: block.id,
              content: content.length > MAX_FILE_BYTES ? content.slice(0, MAX_FILE_BYTES) + '\n[truncated]' : content,
            });
          } catch {
            toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: 'Error: could not read file' });
          }
          continue;
        }

        if (block.name === 'write_project_file') {
          const safePath = resolveSafePath(cwd, toolInput.path);
          if (!safePath) {
            toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: 'Error: path outside project root' });
            continue;
          }
          try {
            mkdirSync(dirname(safePath), { recursive: true });
            writeFileSync(safePath, toolInput.content, 'utf8');
            filesWritten++;
            const rel = relative(cwd, safePath);
            onProgress?.(`Wrote ${rel}`);
            toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: `Written: ${rel}` });
          } catch {
            toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: 'Error: could not write file' });
          }
          continue;
        }

        if (block.name === 'list_project_files') {
          const safePath = resolveSafePath(cwd, toolInput.directory);
          if (!safePath) {
            toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: 'Error: path outside project root' });
            continue;
          }
          if (!existsSync(safePath)) {
            toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: '(directory does not exist)' });
            continue;
          }
          try {
            const entries = readdirSync(safePath, { withFileTypes: true });
            const listing = entries.map((e) => (e.isDirectory() ? `${e.name}/` : e.name)).join('\n');
            toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: listing || '(empty)' });
          } catch {
            toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: 'Error: could not list directory' });
          }
          continue;
        }

        toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: 'Error: unknown tool' });
      }

      if (toolResults.length > 0) {
        messages.push({ role: 'user', content: toolResults });
      }
    }

    return { filesWritten, ran: true };
  } catch {
    return null;
  }
}
