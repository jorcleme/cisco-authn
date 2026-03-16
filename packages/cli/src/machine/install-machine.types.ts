import type { AuthConfig, Framework, ProjectInfo } from '../types.js';

export interface InstallContext {
  cwd: string;
  framework: Framework | null;
  config: AuthConfig | null;
  projectInfo: ProjectInfo | null;
  prefilledConfig: AuthConfig | null;
  prefilledProjectInfo: ProjectInfo | null;
  error: Error | null;
  retryCount: number;
  detectionMethod: 'config-file' | 'package-json' | 'ai-agent' | 'manual' | null;
  detectionConfidence: 'certain' | 'likely' | 'unsure' | null;
  activeEnvName: string | null;
  retryFailedState: 'copilotAuth' | 'detecting' | 'agentExecution' | 'scaffolding' | 'validating' | null;
  agentFilesWritten: number | null;
  copilotToken: string | null;
  model: string | null;
}

export type InstallEvent =
  | { type: 'DETECT_DONE'; framework: Framework; method: InstallContext['detectionMethod']; confidence: InstallContext['detectionConfidence'] }
  | { type: 'DETECT_FAIL'; error: Error; retryable: boolean }
  | { type: 'PROMPT_DONE'; config: AuthConfig; projectInfo: ProjectInfo }
  | { type: 'CANCEL' }
  | { type: 'COPILOT_AUTH_DONE'; token: string }
  | { type: 'COPILOT_AUTH_SKIP' }
  | { type: 'COPILOT_AUTH_FAIL'; error: Error; retryable: boolean }
  | { type: 'AGENT_DONE'; filesWritten: number }
  | { type: 'AGENT_FAIL'; error: Error; retryable: boolean }
  | { type: 'SCAFFOLD_DONE'; filesWritten: number }
  | { type: 'SCAFFOLD_FAIL'; error: Error; retryable: boolean }
  | { type: 'VALIDATE_DONE'; warnings: string[] }
  | { type: 'VALIDATE_FAIL'; error: Error; retryable: boolean }
  | { type: 'RETRY' }
  | { type: 'RETRY_WITH_REPROMPT' }
  | { type: 'ENV_LOADED'; envName: string };

export interface MachineInput {
  cwd: string;
  jsonMode?: boolean;
  prefilledConfig?: AuthConfig;
  prefilledProjectInfo?: ProjectInfo;
  model?: string;
}

export interface DetectOutput {
  framework: Framework;
  method: InstallContext['detectionMethod'];
  confidence: InstallContext['detectionConfidence'];
}

export interface DetectInput {
  cwd: string;
  copilotToken: string | null;
}

export interface CopilotAuthOutput {
  token: string | null;
  skipped: boolean;
}

export interface AgentOutput {
  filesWritten: number;
  ran: boolean;
}

export interface ScaffoldOutput {
  filesWritten: number;
}

export interface ValidateOutput {
  warnings: string[];
}
