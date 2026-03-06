import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import { existsSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { writeEnvLocal, ensureGitignore } from '../src/lib/credential-store.js';

const TEST_DIR = resolve(import.meta.dir, '.tmp-credential-store');

describe('credential-store.ts', () => {
  beforeEach(() => {
    if (existsSync(TEST_DIR)) rmSync(TEST_DIR, { recursive: true, force: true });
    mkdirSync(TEST_DIR, { recursive: true });
  });

  afterEach(() => {
    if (existsSync(TEST_DIR)) rmSync(TEST_DIR, { recursive: true, force: true });
  });

  describe('writeEnvLocal', () => {
    test('creates .env.local with correct content', () => {
      writeEnvLocal(TEST_DIR, {
        CISCO_CLIENT_ID: 'test-id',
        CISCO_CLIENT_SECRET: 'test-secret',
        CISCO_DISCOVERY_URL: 'https://example.com',
      });

      const envPath = join(TEST_DIR, '.env.local');
      expect(existsSync(envPath)).toBe(true);

      const content = readFileSync(envPath, 'utf8');
      expect(content).toContain('CISCO_CLIENT_ID=test-id');
      expect(content).toContain('CISCO_CLIENT_SECRET=test-secret');
      expect(content).toContain('CISCO_DISCOVERY_URL=https://example.com');
    });

    test('file ends with newline', () => {
      writeEnvLocal(TEST_DIR, { KEY: 'value' });
      const content = readFileSync(join(TEST_DIR, '.env.local'), 'utf8');
      expect(content.endsWith('\n')).toBe(true);
    });

    test('auto-creates .gitignore with .env.local entry', () => {
      writeEnvLocal(TEST_DIR, { KEY: 'value' });

      const gitignorePath = join(TEST_DIR, '.gitignore');
      expect(existsSync(gitignorePath)).toBe(true);

      const content = readFileSync(gitignorePath, 'utf8');
      expect(content).toContain('.env.local');
    });

    test('writes .env.local not .env', () => {
      writeEnvLocal(TEST_DIR, { KEY: 'value' });

      expect(existsSync(join(TEST_DIR, '.env.local'))).toBe(true);
      expect(existsSync(join(TEST_DIR, '.env'))).toBe(false);
    });

    test('each line has KEY=VALUE format', () => {
      writeEnvLocal(TEST_DIR, {
        A: '1',
        B: '2',
        C: '3',
      });

      const content = readFileSync(join(TEST_DIR, '.env.local'), 'utf8');
      const lines = content.trim().split('\n');
      expect(lines.length).toBe(3);

      for (const line of lines) {
        expect(line).toMatch(/^[A-Z_]+=.+$/);
      }
    });
  });

  describe('ensureGitignore', () => {
    test('creates .gitignore if it does not exist', () => {
      ensureGitignore(TEST_DIR, ['.env.local']);

      const path = join(TEST_DIR, '.gitignore');
      expect(existsSync(path)).toBe(true);

      const content = readFileSync(path, 'utf8');
      expect(content).toContain('.env.local');
    });

    test('appends missing entries to existing .gitignore', () => {
      const gitignorePath = join(TEST_DIR, '.gitignore');
      writeFileSync(gitignorePath, 'node_modules\n', 'utf8');

      ensureGitignore(TEST_DIR, ['.env.local']);

      const content = readFileSync(gitignorePath, 'utf8');
      expect(content).toContain('node_modules');
      expect(content).toContain('.env.local');
    });

    test('is idempotent — no duplicates', () => {
      const gitignorePath = join(TEST_DIR, '.gitignore');
      writeFileSync(gitignorePath, '.env.local\n', 'utf8');

      ensureGitignore(TEST_DIR, ['.env.local']);

      const content = readFileSync(gitignorePath, 'utf8');
      const matches = content.match(/\.env\.local/g);
      expect(matches?.length).toBe(1);
    });

    test('handles multiple entries at once', () => {
      ensureGitignore(TEST_DIR, ['.env.local', '.env.production']);

      const content = readFileSync(join(TEST_DIR, '.gitignore'), 'utf8');
      expect(content).toContain('.env.local');
      expect(content).toContain('.env.production');
    });

    test('preserves existing content', () => {
      const gitignorePath = join(TEST_DIR, '.gitignore');
      writeFileSync(gitignorePath, 'node_modules\ndist\n', 'utf8');

      ensureGitignore(TEST_DIR, ['.env.local']);

      const content = readFileSync(gitignorePath, 'utf8');
      expect(content).toContain('node_modules');
      expect(content).toContain('dist');
      expect(content).toContain('.env.local');
    });

    test('handles gitignore without trailing newline', () => {
      const gitignorePath = join(TEST_DIR, '.gitignore');
      writeFileSync(gitignorePath, 'node_modules', 'utf8'); // no trailing newline

      ensureGitignore(TEST_DIR, ['.env.local']);

      const content = readFileSync(gitignorePath, 'utf8');
      expect(content).toContain('node_modules');
      expect(content).toContain('.env.local');
      // Should not run entries together on same line
      expect(content).not.toContain('node_modules.env.local');
    });
  });
});
