import type { AgentLLMClient, LLMCompleteOptions, LLMCompleteResult, ContentBlock, LLMMessage } from '../agent-llm-client.js';

const COPILOT_API_BASE = 'https://api.githubcopilot.com';

interface OpenAIFunction {
  name: string;
  description: string;
  parameters: {
    type: string;
    properties: Record<string, { type: string; description: string }>;
    required: string[];
  };
}

interface OpenAITool {
  type: 'function';
  function: OpenAIFunction;
}

interface OpenAIToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: OpenAIToolCall[];
  tool_call_id?: string;
}

interface OpenAIChoice {
  index: number;
  message: OpenAIMessage;
  finish_reason: string;
}

interface OpenAIChatCompletion {
  id: string;
  object: string;
  choices: OpenAIChoice[];
}

export class CopilotProvider implements AgentLLMClient {
  readonly providerName = 'github-copilot';
  private bearerToken: string;

  constructor(bearerToken: string) {
    this.bearerToken = bearerToken;
  }

  async complete(options: LLMCompleteOptions): Promise<LLMCompleteResult> {
    const openAIMessages = this.toOpenAIMessages(options.system, options.messages);
    const openAITools = this.toOpenAITools(options.tools);

    const body: Record<string, unknown> = {
      model: options.model,
      max_tokens: options.max_tokens,
      messages: openAIMessages,
    };

    if (openAITools.length > 0) {
      body.tools = openAITools;
      body.tool_choice = 'auto';
    }

    const res = await fetch(`${COPILOT_API_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.bearerToken}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Editor-Version': 'vscode/1.99.0',
        'Editor-Plugin-Version': 'copilot/1.234.0',
        'Copilot-Integration-Id': 'vscode-chat',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Copilot API error ${res.status}: ${text}`);
    }

    const completion = (await res.json()) as OpenAIChatCompletion;
    return this.fromOpenAICompletion(completion);
  }

  private toOpenAIMessages(system: string, messages: LLMMessage[]): OpenAIMessage[] {
    const result: OpenAIMessage[] = [{ role: 'system', content: system }];

    for (const msg of messages) {
      if (typeof msg.content === 'string') {
        result.push({ role: msg.role as 'user' | 'assistant', content: msg.content });
        continue;
      }

      const blocks = msg.content;

      if (msg.role === 'assistant') {
        const textBlocks = blocks.filter((b) => b.type === 'text');
        const toolUseBlocks = blocks.filter((b) => b.type === 'tool_use');

        const toolCalls: OpenAIToolCall[] = toolUseBlocks.map((b) => ({
          id: b.id ?? `call_${b.name}`,
          type: 'function' as const,
          function: {
            name: b.name ?? '',
            arguments: JSON.stringify(b.input ?? {}),
          },
        }));

        const textContent = textBlocks.map((b) => b.text ?? '').join('\n') || null;
        result.push({
          role: 'assistant',
          content: textContent,
          ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
        });
        continue;
      }

      if (msg.role === 'user') {
        const toolResultBlocks = blocks.filter((b) => b.type === 'tool_result');
        const textBlocks = blocks.filter((b) => b.type === 'text');

        if (textBlocks.length > 0) {
          result.push({
            role: 'user',
            content: textBlocks.map((b) => b.text ?? '').join('\n'),
          });
        }

        for (const tr of toolResultBlocks) {
          result.push({
            role: 'tool',
            content: tr.content ?? '',
            tool_call_id: tr.tool_use_id ?? '',
          });
        }
        continue;
      }
    }

    return result;
  }

  private toOpenAITools(tools: LLMCompleteOptions['tools']): OpenAITool[] {
    return tools.map((t) => ({
      type: 'function' as const,
      function: {
        name: t.name,
        description: t.description,
        parameters: t.input_schema,
      },
    }));
  }

  private fromOpenAICompletion(completion: OpenAIChatCompletion): LLMCompleteResult {
    const choice = completion.choices[0];
    if (!choice) {
      return { stop_reason: 'end_turn', content: [] };
    }

    const msg = choice.message;
    const content: ContentBlock[] = [];

    if (msg.content) {
      content.push({ type: 'text', text: msg.content });
    }

    if (msg.tool_calls) {
      for (const tc of msg.tool_calls) {
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(tc.function.arguments) as Record<string, unknown>;
        } catch {
          parsed = {};
        }
        content.push({
          type: 'tool_use',
          id: tc.id,
          name: tc.function.name,
          input: parsed,
        });
      }
    }

    const finishReason = choice.finish_reason;
    const stop_reason =
      finishReason === 'tool_calls' ? 'tool_use' :
      finishReason === 'stop' ? 'end_turn' :
      finishReason ?? 'end_turn';

    return { stop_reason, content };
  }
}
