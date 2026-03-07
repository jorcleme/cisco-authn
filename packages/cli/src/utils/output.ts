/**
 * Dual output mode utilities.
 * Human-readable output for TTY, structured JSON for CI/agent consumption.
 */

export type OutputMode = 'human' | 'json';

export interface OutputEvent {
  type:
    | 'detection'
    | 'scaffold'
    | 'validation'
    | 'complete'
    | 'error'
    | 'env:added'
    | 'env:switched'
    | 'env:list'
    | 'env:removed'
    | 'install:non-interactive'
    | 'install:flags-validated';
  data: Record<string, unknown>;
  timestamp: string;
}

let _mode: OutputMode | null = null;

/**
 * Resolves the output mode. Once resolved, the mode is cached for the session.
 *
 * Priority:
 * 1. Explicit --json flag
 * 2. Non-TTY stdout (piped output → JSON mode for CI)
 * 3. CISCO_NO_PROMPT=1 env var
 * 4. Default: human
 */
export function resolveOutputMode(jsonFlag?: boolean): OutputMode {
  if (_mode !== null) return _mode;

  if (jsonFlag) {
    _mode = 'json';
  } else if (!process.stdout.isTTY) {
    _mode = 'json';
  } else if (process.env.CISCO_NO_PROMPT === '1') {
    _mode = 'json';
  } else {
    _mode = 'human';
  }

  return _mode;
}

/**
 * Returns true if the current output mode is JSON.
 */
export function isJsonMode(): boolean {
  return (_mode ?? resolveOutputMode()) === 'json';
}

/**
 * Log a human-readable message.
 * In JSON mode, this is a no-op (nothing goes to stdout).
 */
export function log(msg: string): void {
  if (!isJsonMode()) {
    process.stderr.write(msg + '\n');
  }
}

/**
 * Emit a structured JSON event to stdout.
 * In human mode, this is a no-op.
 */
export function logJson(event: OutputEvent): void {
  if (isJsonMode()) {
    process.stdout.write(JSON.stringify(event) + '\n');
  }
}

/**
 * Log an error message. Always goes to stderr regardless of output mode.
 */
export function logError(msg: string, err?: Error): void {
  const line = err ? `${msg}: ${err.message}` : msg;
  process.stderr.write(line + '\n');
}

/**
 * Reset the cached output mode. Only used in tests.
 * Pass an explicit mode to force a specific mode without environment detection.
 */
export function _resetOutputMode(force?: OutputMode): void {
  _mode = force ?? null;
}
