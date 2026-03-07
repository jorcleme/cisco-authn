export type MessageRole = 'user' | 'assistant';

export interface ContentBlock {
  type: 'text' | 'tool_use' | 'tool_result';
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  tool_use_id?: string;
  content?: string;
}

export interface LLMMessage {
  role: MessageRole;
  content: string | ContentBlock[];
}

export interface LLMTool {
  name: string;
  description: string;
  input_schema: {
    type: 'object';
    properties: Record<string, { type: string; description: string }>;
    required: string[];
  };
}

export interface LLMCompleteOptions {
  model: string;
  system: string;
  messages: LLMMessage[];
  tools: LLMTool[];
  max_tokens: number;
}

export interface LLMCompleteResult {
  stop_reason: 'end_turn' | 'tool_use' | 'max_tokens' | string;
  content: ContentBlock[];
}

export interface AgentLLMClient {
  complete(options: LLMCompleteOptions): Promise<LLMCompleteResult>;
  readonly providerName: string;
}
