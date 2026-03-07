import { z } from 'zod';

export const EventTypeSchema = z.enum([
  'cli:start',
  'detection:start',
  'detection:complete',
  'detection:failed',
  'prompting:start',
  'prompting:complete',
  'env:loaded',
  'copilot:auth-start',
  'copilot:auth-device-code',
  'copilot:auth-waiting',
  'copilot:auth-complete',
  'copilot:auth-skipped',
  'copilot:auth-error',
  'agent:start',
  'agent:progress',
  'agent:complete',
  'agent:error',
  'agent:skipped',
  'scaffold:start',
  'scaffold:file',
  'scaffold:complete',
  'validation:start',
  'validation:complete',
  'retry:prompt-shown',
  'retry:confirmed',
  'retry:reprompting',
  'retry:cancelled',
  'done',
  'error',
  'env:added',
  'env:switched',
  'env:list',
  'env:removed',
  'install:non-interactive',
  'install:flags-validated',
]);

export const EventLevelSchema = z.enum(['info', 'warn', 'error', 'success']);

export const NDJSONEventSchema = z.object({
  schemaVersion: z.literal(1),
  type: EventTypeSchema,
  ts: z.number(),
  level: EventLevelSchema,
  payload: z.record(z.string(), z.unknown()),
});

export type NDJSONEvent = z.infer<typeof NDJSONEventSchema>;
export type NDJSONEventType = z.infer<typeof EventTypeSchema>;
export type NDJSONEventLevel = z.infer<typeof EventLevelSchema>;
