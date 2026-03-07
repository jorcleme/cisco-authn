import { describe, test, expect, beforeEach } from 'bun:test';
import { NDJSONEmitter, createEvent } from '../src/streaming/ndjson-emitter.js';
import { _resetOutputMode, resolveOutputMode } from '../src/utils/output.js';
import type { NDJSONEvent } from '../src/streaming/event-types.js';

function withStdoutCapture(fn: () => void): string {
  const chunks: string[] = [];
  const orig = process.stdout.write.bind(process.stdout);
  process.stdout.write = ((chunk: string | Uint8Array) => {
    chunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  }) as typeof process.stdout.write;
  try {
    fn();
  } finally {
    process.stdout.write = orig;
  }
  return chunks.join('');
}

function parseNDJSON(raw: string): NDJSONEvent[] {
  return raw
    .split('\n')
    .filter((l) => l.trim().length > 0)
    .map((l) => JSON.parse(l) as NDJSONEvent);
}

describe('NDJSON event ordering contract', () => {
  beforeEach(() => {
    _resetOutputMode();
    resolveOutputMode(true);
  });

  test('events are emitted in the order they were called', () => {
    const emitter = new NDJSONEmitter();
    const output = withStdoutCapture(() => {
      emitter.emit(createEvent('cli:start', 'info', { cwd: '/a' }));
      emitter.emit(createEvent('detection:start', 'info', {}));
      emitter.emit(createEvent('detection:complete', 'success', { framework: 'nextjs' }));
      emitter.emit(createEvent('prompting:start', 'info', {}));
      emitter.emit(createEvent('prompting:complete', 'success', {}));
      emitter.emit(createEvent('scaffold:start', 'info', {}));
      emitter.emit(createEvent('scaffold:complete', 'success', {}));
      emitter.emit(createEvent('done', 'success', {}));
    });

    const events = parseNDJSON(output);
    const types = events.map((e) => e.type);

    expect(types).toStrictEqual([
      'cli:start',
      'detection:start',
      'detection:complete',
      'prompting:start',
      'prompting:complete',
      'scaffold:start',
      'scaffold:complete',
      'done',
    ]);
  });

  test('ts field is monotonically non-decreasing across emissions', () => {
    const emitter = new NDJSONEmitter();
    const output = withStdoutCapture(() => {
      emitter.emit(createEvent('cli:start', 'info', {}));
      emitter.emit(createEvent('detection:start', 'info', {}));
      emitter.emit(createEvent('detection:complete', 'success', {}));
      emitter.emit(createEvent('done', 'success', {}));
    });

    const events = parseNDJSON(output);
    for (let i = 1; i < events.length; i++) {
      expect(events[i]!.ts).toBeGreaterThanOrEqual(events[i - 1]!.ts);
    }
  });

  test('each emitted line is valid JSON parseable independently', () => {
    const emitter = new NDJSONEmitter();
    const output = withStdoutCapture(() => {
      emitter.emit(createEvent('cli:start', 'info', { cwd: '/test' }));
      emitter.emit(createEvent('detection:start', 'info', {}));
      emitter.emit(createEvent('done', 'success', {}));
    });

    const lines = output.split('\n').filter((l) => l.trim().length > 0);
    expect(lines).toHaveLength(3);
    for (const line of lines) {
      expect(() => JSON.parse(line)).not.toThrow();
    }
  });

  test('each line ends with exactly one newline (NDJSON format)', () => {
    const emitter = new NDJSONEmitter();
    const output = withStdoutCapture(() => {
      emitter.emit(createEvent('cli:start', 'info', {}));
      emitter.emit(createEvent('done', 'success', {}));
    });

    const lines = output.split('\n');
    expect(lines[lines.length - 1]).toBe('');
    const nonEmpty = lines.filter((l) => l.length > 0);
    expect(nonEmpty).toHaveLength(2);
    for (const line of nonEmpty) {
      expect(line.trim()).toBe(line);
    }
  });

  test('schemaVersion is 1 on every emitted event', () => {
    const emitter = new NDJSONEmitter();
    const output = withStdoutCapture(() => {
      emitter.emit(createEvent('cli:start', 'info', {}));
      emitter.emit(createEvent('detection:start', 'info', {}));
      emitter.emit(createEvent('error', 'error', { message: 'oops' }));
    });

    const events = parseNDJSON(output);
    for (const event of events) {
      expect(event.schemaVersion).toBe(1);
    }
  });

  test('retry event sequence ordering is preserved', () => {
    const emitter = new NDJSONEmitter();
    const output = withStdoutCapture(() => {
      emitter.emit(createEvent('scaffold:start', 'info', {}));
      emitter.emit(createEvent('retry:prompt-shown', 'warn', { failedState: 'scaffolding', retryCount: 1 }));
      emitter.emit(createEvent('retry:confirmed', 'info', { failedState: 'scaffolding' }));
      emitter.emit(createEvent('scaffold:start', 'info', {}));
      emitter.emit(createEvent('scaffold:complete', 'success', {}));
    });

    const events = parseNDJSON(output);
    expect(events[0]!.type).toBe('scaffold:start');
    expect(events[1]!.type).toBe('retry:prompt-shown');
    expect(events[2]!.type).toBe('retry:confirmed');
    expect(events[3]!.type).toBe('scaffold:start');
    expect(events[4]!.type).toBe('scaffold:complete');
  });

  test('retry:reprompting event is emitted between awaitingRetry and re-prompting', () => {
    const emitter = new NDJSONEmitter();
    const output = withStdoutCapture(() => {
      emitter.emit(createEvent('retry:prompt-shown', 'warn', { failedState: 'scaffolding', retryCount: 1 }));
      emitter.emit(createEvent('retry:reprompting', 'info', { failedState: 'scaffolding' }));
      emitter.emit(createEvent('prompting:start', 'info', {}));
    });

    const events = parseNDJSON(output);
    expect(events.map((e) => e.type)).toStrictEqual([
      'retry:prompt-shown',
      'retry:reprompting',
      'prompting:start',
    ]);
  });

  test('payload is preserved exactly in emitted JSON', () => {
    const emitter = new NDJSONEmitter();
    const output = withStdoutCapture(() => {
      emitter.emit(createEvent('detection:complete', 'success', {
        framework: 'nextjs',
        confidence: 'certain',
        method: 'config-file',
      }));
    });

    const [event] = parseNDJSON(output);
    expect(event!.payload['framework']).toBe('nextjs');
    expect(event!.payload['confidence']).toBe('certain');
    expect(event!.payload['method']).toBe('config-file');
  });
});
