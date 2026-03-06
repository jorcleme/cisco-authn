import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Writes a .env.local file with the given key-value pairs.
 * Always writes to .env.local (not .env) — the file is gitignored by default
 * in most frameworks and less likely to be accidentally committed.
 *
 * Immediately calls ensureGitignore after writing to guarantee the file is ignored.
 */
export function writeEnvLocal(dir: string, vars: Record<string, string>): void {
  const content =
    Object.entries(vars)
      .map(([key, value]) => `${key}=${value}`)
      .join('\n') + '\n';

  writeFileSync(join(dir, '.env.local'), content, 'utf8');
  ensureGitignore(dir, ['.env.local']);
}

/**
 * Ensures that every entry in `entries` appears in the project's .gitignore.
 * Creates .gitignore if it doesn't exist. Idempotent — no duplicates.
 */
export function ensureGitignore(dir: string, entries: string[]): void {
  const gitignorePath = join(dir, '.gitignore');
  let content = '';

  if (existsSync(gitignorePath)) {
    content = readFileSync(gitignorePath, 'utf8');
  }

  const lines = content.split('\n');
  const missing = entries.filter((entry) => !lines.some((line) => line.trim() === entry));

  if (missing.length === 0) return;

  // Ensure file ends with newline before appending
  const needsNewline = content.length > 0 && !content.endsWith('\n');
  const addition = (needsNewline ? '\n' : '') + missing.join('\n') + '\n';

  writeFileSync(gitignorePath, content + addition, 'utf8');
}
