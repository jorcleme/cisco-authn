import type { InstallContext, InstallEvent } from './install-machine.types.js';

export const canRetry = ({ context }: { context: InstallContext }): boolean =>
  context.retryCount < 3;

export const hasCredentials = ({ context }: { context: InstallContext }): boolean =>
  !!(context.config?.credentials?.clientId && context.config?.credentials?.discoveryUrl);

export const isRetryable = ({ event }: { event: InstallEvent }): boolean =>
  'retryable' in event && event.retryable === true;

export const hasLLMProvider = ({ context }: { context: InstallContext }): boolean =>
  Boolean(context.copilotToken) || Boolean(process.env.ANTHROPIC_API_KEY);
