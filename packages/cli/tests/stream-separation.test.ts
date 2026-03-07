import { describe, test, expect, beforeEach } from 'bun:test';
import { NDJSONEmitter, createEvent } from '../src/streaming/ndjson-emitter.js';
import { _resetOutputMode, resolveOutputMode } from '../src/utils/output.js';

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

function withStderrCapture(fn: () => void): string {
  const chunks: string[] = [];
  const orig = process.stderr.write.bind(process.stderr);
  process.stderr.write = ((chunk: string | Uint8Array) => {
    chunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  }) as typeof process.stderr.write;
  try {
    fn();
  } finally {
    process.stderr.write = orig;
  }
  return chunks.join('');
}

function withBothCapture(fn: () => void): { stdout: string; stderr: string } {
  const stdoutChunks: string[] = [];
  const stderrChunks: string[] = [];
  const origOut = process.stdout.write.bind(process.stdout);
  const origErr = process.stderr.write.bind(process.stderr);
  process.stdout.write = ((chunk: string | Uint8Array) => {
    stdoutChunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  }) as typeof process.stdout.write;
  process.stderr.write = ((chunk: string | Uint8Array) => {
    stderrChunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  }) as typeof process.stderr.write;
  try {
    fn();
  } finally {
    process.stdout.write = origOut;
    process.stderr.write = origErr;
  }
  return { stdout: stdoutChunks.join(''), stderr: stderrChunks.join('') };
}

describe('stream separation — JSON mode', () => {
  beforeEach(() => {
    _resetOutputMode();
    resolveOutputMode(true);
  });

  test('in JSON mode, events go to stdout only (nothing to stderr)', () => {
    const emitter = new NDJSONEmitter();
    const { stdout, stderr } = withBothCapture(() => {
      emitter.emit(createEvent('cli:start', 'info', { cwd: '/test' }));
      emitter.emit(createEvent('detection:start', 'info', {}));
      emitter.emit(createEvent('done', 'success', {}));
    });

    expect(stdout.trim().length).toBeGreaterThan(0);
    expect(stderr.trim().length).toBe(0);
  });

  test('in JSON mode, each stdout line is valid NDJSON', () => {
    const emitter = new NDJSONEmitter();
    const stdout = withStdoutCapture(() => {
      emitter.emit(createEvent('cli:start', 'info', {}));
      emitter.emit(createEvent('error', 'error', { message: 'fail' }));
    });

    const lines = stdout.split('\n').filter((l) => l.trim().length > 0);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      const parsed = JSON.parse(line) as Record<string, unknown>;
      expect(parsed['schemaVersion']).toBe(1);
      expect(typeof parsed['type']).toBe('string');
      expect(typeof parsed['ts']).toBe('number');
      expect(typeof parsed['level']).toBe('string');
    }
  });

  test('in JSON mode, event structure is identical regardless of level', () => {
    const emitter = new NDJSONEmitter();
    const stdout = withStdoutCapture(() => {
      emitter.emit(createEvent('cli:start', 'info', {}));
      emitter.emit(createEvent('retry:prompt-shown', 'warn', { failedState: 'detecting' }));
      emitter.emit(createEvent('error', 'error', { message: 'fail' }));
      emitter.emit(createEvent('done', 'success', {}));
    });

    const lines = stdout.split('\n').filter((l) => l.trim().length > 0);
    const events = lines.map((l) => JSON.parse(l) as Record<string, unknown>);

    for (const event of events) {
      expect(event).toHaveProperty('schemaVersion');
      expect(event).toHaveProperty('type');
      expect(event).toHaveProperty('ts');
      expect(event).toHaveProperty('level');
      expect(event).toHaveProperty('payload');
    }
  });

  test('in JSON mode, redaction still applies', () => {
    const emitter = new NDJSONEmitter();
    const stdout = withStdoutCapture(() => {
      emitter.emit(createEvent('env:added', 'success', {
        clientSecret: 'should-be-redacted',
        name: 'staging',
      }));
    });

    const parsed = JSON.parse(stdout.trim()) as { payload: Record<string, string> };
    expect(parsed.payload['clientSecret']).toBe('***REDACTED***');
    expect(parsed.payload['name']).toBe('staging');
  });
});

describe('stream separation — human mode', () => {
  beforeEach(() => {
    _resetOutputMode('human');
  });

  test('in human mode, events go to stderr only (nothing to stdout)', () => {
    const emitter = new NDJSONEmitter();
    const { stdout, stderr } = withBothCapture(() => {
      emitter.emit(createEvent('cli:start', 'info', {}));
      emitter.emit(createEvent('detection:start', 'info', {}));
      emitter.emit(createEvent('done', 'success', {}));
    });

    expect(stderr.trim().length).toBeGreaterThan(0);
    expect(stdout.trim().length).toBe(0);
  });

  test('in human mode, stderr lines are human-readable prefixed strings', () => {
    const emitter = new NDJSONEmitter();
    const stderr = withStderrCapture(() => {
      emitter.emit(createEvent('cli:start', 'info', {}));
      emitter.emit(createEvent('retry:prompt-shown', 'warn', { failedState: 'detecting' }));
      emitter.emit(createEvent('error', 'error', { message: 'oops' }));
      emitter.emit(createEvent('done', 'success', {}));
    });

    const lines = stderr.split('\n').filter((l) => l.trim().length > 0);
    expect(lines[0]).toBe('[info] cli:start');
    expect(lines[1]).toBe('[warn] retry:prompt-shown');
    expect(lines[2]).toBe('[error] error');
    expect(lines[3]).toBe('[ok] done');
  });

  test('in human mode, stderr output is NOT valid JSON', () => {
    const emitter = new NDJSONEmitter();
    const stderr = withStderrCapture(() => {
      emitter.emit(createEvent('cli:start', 'info', {}));
    });

    const lines = stderr.split('\n').filter((l) => l.trim().length > 0);
    for (const line of lines) {
      expect(() => JSON.parse(line)).toThrow();
    }
  });
});

describe('stream separation — mode switch consistency', () => {
  test('switching from human to json mode changes output destination', () => {
    _resetOutputMode('human');

    const emitterHuman = new NDJSONEmitter();
    const { stdout: stdoutHuman, stderr: stderrHuman } = withBothCapture(() => {
      emitterHuman.emit(createEvent('cli:start', 'info', {}));
    });

    _resetOutputMode();
    resolveOutputMode(true);

    const emitterJson = new NDJSONEmitter();
    const { stdout: stdoutJson, stderr: stderrJson } = withBothCapture(() => {
      emitterJson.emit(createEvent('cli:start', 'info', {}));
    });

    expect(stderrHuman.trim().length).toBeGreaterThan(0);
    expect(stdoutHuman.trim().length).toBe(0);
    expect(stdoutJson.trim().length).toBeGreaterThan(0);
    expect(stderrJson.trim().length).toBe(0);
  });
});
