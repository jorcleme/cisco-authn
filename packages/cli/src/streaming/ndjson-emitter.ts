import { isJsonMode } from '../utils/output.js';
import { NDJSONEventSchema, type NDJSONEvent, type NDJSONEventLevel, type NDJSONEventType } from './event-types.js';

const SECRET_KEYS = ['secret', 'token', 'password', 'auth'];

function redactPayload(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redactPayload(item));
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const redacted: Record<string, unknown> = {};
    for (const [key, nestedValue] of Object.entries(obj)) {
      const lower = key.toLowerCase();
      if (SECRET_KEYS.some((marker) => lower.includes(marker))) {
        redacted[key] = '***REDACTED***';
      } else {
        redacted[key] = redactPayload(nestedValue);
      }
    }
    return redacted;
  }
  return value;
}

function toStderrLine(type: NDJSONEventType, level: NDJSONEventLevel): string {
  if (level === 'error') return `[error] ${type}`;
  if (level === 'warn') return `[warn] ${type}`;
  if (level === 'success') return `[ok] ${type}`;
  return `[info] ${type}`;
}

export class NDJSONEmitter {
  emit(event: NDJSONEvent): void {
    const parsed = NDJSONEventSchema.parse({
      ...event,
      payload: redactPayload(event.payload) as Record<string, unknown>,
    });
    if (isJsonMode()) {
      process.stdout.write(`${JSON.stringify(parsed)}\n`);
      return;
    }

    process.stderr.write(`${toStderrLine(parsed.type, parsed.level)}\n`);
  }
}

export function createEvent(
  type: NDJSONEventType,
  level: NDJSONEventLevel,
  payload: Record<string, unknown> = {},
): NDJSONEvent {
  return {
    schemaVersion: 1,
    type,
    level,
    payload,
    ts: Date.now(),
  };
}
