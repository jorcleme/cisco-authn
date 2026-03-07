import Anthropic from '@anthropic-ai/sdk';
import type { AgentLLMClient, LLMCompleteOptions, LLMCompleteResult, ContentBlock } from '../agent-llm-client.js';

export class AnthropicProvider implements AgentLLMClient {
  readonly providerName = 'anthropic';
  private client: Anthropic;

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey });
  }

  async complete(options: LLMCompleteOptions): Promise<LLMCompleteResult> {
    const response = await this.client.messages.create({
      model: options.model,
      max_tokens: options.max_tokens,
      system: options.system,
      tools: options.tools as Anthropic.Tool[],
      messages: options.messages as Anthropic.MessageParam[],
    });

    return {
      stop_reason: response.stop_reason ?? 'end_turn',
      content: response.content as ContentBlock[],
    };
  }
}
