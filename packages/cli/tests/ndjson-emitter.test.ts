import { describe, expect, test } from 'bun:test';
import { NDJSONEmitter, createEvent } from '../src/streaming/ndjson-emitter.js';
import { _resetOutputMode, resolveOutputMode } from '../src/utils/output.js';

function withStdoutCapture(fn: () => void): string {
  const chunks: string[] = [];
  const originalWrite = process.stdout.write.bind(process.stdout);
  process.stdout.write = ((chunk: string | Uint8Array) => {
    chunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  }) as typeof process.stdout.write;

  try {
    fn();
  } finally {
    process.stdout.write = originalWrite;
  }

  return chunks.join('');
}

describe('ndjson-emitter', () => {
  test('emits schemaVersion=1 JSON event in json mode', () => {
    _resetOutputMode();
    resolveOutputMode(true);

    const emitter = new NDJSONEmitter();
    const output = withStdoutCapture(() => {
      emitter.emit(createEvent('env:added', 'success', { name: 'staging' }));
    });

    const parsed = JSON.parse(output.trim()) as Record<string, unknown>;
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.type).toBe('env:added');
    expect(parsed.level).toBe('success');
  });

  test('redacts secret-like payload keys', () => {
    _resetOutputMode();
    resolveOutputMode(true);

    const emitter = new NDJSONEmitter();
    const output = withStdoutCapture(() => {
      emitter.emit(
        createEvent('env:added', 'success', {
          clientSecret: 'super-secret',
          authToken: 'abc123',
          nested: { password: 'hidden' },
          safe: 'value',
        }),
      );
    });

    const parsed = JSON.parse(output.trim()) as {
      payload: {
        clientSecret: string;
        authToken: string;
        nested: { password: string };
        safe: string;
      };
    };

    expect(parsed.payload.clientSecret).toBe('***REDACTED***');
    expect(parsed.payload.authToken).toBe('***REDACTED***');
    expect(parsed.payload.nested.password).toBe('***REDACTED***');
    expect(parsed.payload.safe).toBe('value');
  });
});
