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
  retryFailedState: 'detecting' | 'scaffolding' | 'validating' | null;
}

export type InstallEvent =
  | { type: 'DETECT_DONE'; framework: Framework; method: InstallContext['detectionMethod']; confidence: InstallContext['detectionConfidence'] }
  | { type: 'DETECT_FAIL'; error: Error; retryable: boolean }
  | { type: 'PROMPT_DONE'; config: AuthConfig; projectInfo: ProjectInfo }
  | { type: 'CANCEL' }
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
}

export interface DetectOutput {
  framework: Framework;
  method: InstallContext['detectionMethod'];
  confidence: InstallContext['detectionConfidence'];
}

export interface ScaffoldOutput {
  filesWritten: number;
}

export interface ValidateOutput {
  warnings: string[];
}
