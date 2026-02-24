import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { detectFramework, detectSrcDir, detectPackageManager } from '../src/detect.js';

const TEST_DIR = resolve(import.meta.dir, '.tmp-detect');

function makeDir(rel: string) {
  mkdirSync(join(TEST_DIR, rel), { recursive: true });
}

function makeFile(rel: string, content = '') {
  const abs = join(TEST_DIR, rel);
  mkdirSync(join(TEST_DIR, rel.split('/').slice(0, -1).join('/')), { recursive: true });
  writeFileSync(abs, content, 'utf8');
}

describe('detect.ts', () => {
  beforeEach(() => {
    if (existsSync(TEST_DIR)) rmSync(TEST_DIR, { recursive: true, force: true });
    mkdirSync(TEST_DIR, { recursive: true });
  });

  afterEach(() => {
    if (existsSync(TEST_DIR)) rmSync(TEST_DIR, { recursive: true, force: true });
  });

  describe('detectFramework', () => {
    describe('config file detection', () => {
      test('detects sveltekit via svelte.config.js', () => {
        makeFile('svelte.config.js', 'export default {}');
        expect(detectFramework(TEST_DIR)).toBe('sveltekit');
      });

      test('detects sveltekit via svelte.config.ts', () => {
        makeFile('svelte.config.ts', 'export default {}');
        expect(detectFramework(TEST_DIR)).toBe('sveltekit');
      });

      test('detects sveltekit via svelte.config.mjs', () => {
        makeFile('svelte.config.mjs', 'export default {}');
        expect(detectFramework(TEST_DIR)).toBe('sveltekit');
      });

      test('detects nextjs via next.config.js', () => {
        makeFile('next.config.js', 'module.exports = {}');
        expect(detectFramework(TEST_DIR)).toBe('nextjs');
      });

      test('detects nextjs via next.config.ts', () => {
        makeFile('next.config.ts', 'export default {}');
        expect(detectFramework(TEST_DIR)).toBe('nextjs');
      });

      test('detects nextjs via next.config.mjs', () => {
        makeFile('next.config.mjs', 'export default {}');
        expect(detectFramework(TEST_DIR)).toBe('nextjs');
      });

      test('detects nuxt via nuxt.config.ts', () => {
        makeFile('nuxt.config.ts', 'export default {}');
        expect(detectFramework(TEST_DIR)).toBe('nuxt');
      });

      test('detects nuxt via nuxt.config.js', () => {
        makeFile('nuxt.config.js', 'export default {}');
        expect(detectFramework(TEST_DIR)).toBe('nuxt');
      });

      test('detects nuxt via nuxt.config.mjs', () => {
        makeFile('nuxt.config.mjs', 'export default {}');
        expect(detectFramework(TEST_DIR)).toBe('nuxt');
      });

      test('detects python via pyproject.toml with fastapi', () => {
        makeFile('pyproject.toml', '[tool.poetry.dependencies]\nfastapi = "^0.100"');
        expect(detectFramework(TEST_DIR)).toBe('python');
      });

      test('detects python via pyproject.toml with flask', () => {
        makeFile('pyproject.toml', '[tool.poetry.dependencies]\nflask = "^3.0"');
        expect(detectFramework(TEST_DIR)).toBe('python');
      });

      test('returns null for pyproject.toml without fastapi or flask', () => {
        makeFile('pyproject.toml', '[tool.poetry.dependencies]\nrequests = "^2.0"');
        expect(detectFramework(TEST_DIR)).toBeNull();
      });
    });

    describe('package.json dep fallback', () => {
      test('detects sveltekit via @sveltejs/kit dep', () => {
        makeFile('package.json', JSON.stringify({ dependencies: { '@sveltejs/kit': '^2.0.0' } }));
        expect(detectFramework(TEST_DIR)).toBe('sveltekit');
      });

      test('detects nextjs via next dep', () => {
        makeFile('package.json', JSON.stringify({ dependencies: { next: '^14.0.0' } }));
        expect(detectFramework(TEST_DIR)).toBe('nextjs');
      });

      test('detects nuxt via nuxt dep', () => {
        makeFile('package.json', JSON.stringify({ devDependencies: { nuxt: '^3.0.0' } }));
        expect(detectFramework(TEST_DIR)).toBe('nuxt');
      });

      test('detects sveltekit via devDependencies', () => {
        makeFile('package.json', JSON.stringify({ devDependencies: { '@sveltejs/kit': '^2.0.0' } }));
        expect(detectFramework(TEST_DIR)).toBe('sveltekit');
      });

      test('returns null when package.json has no recognized deps', () => {
        makeFile('package.json', JSON.stringify({ dependencies: { express: '^4.0.0' } }));
        expect(detectFramework(TEST_DIR)).toBeNull();
      });
    });

    describe('config file takes priority over package.json', () => {
      test('svelte.config.js wins over next dep in package.json', () => {
        makeFile('svelte.config.js', 'export default {}');
        makeFile('package.json', JSON.stringify({ dependencies: { next: '^14.0.0' } }));
        expect(detectFramework(TEST_DIR)).toBe('sveltekit');
      });
    });

    describe('returns null when nothing detected', () => {
      test('returns null for an empty directory', () => {
        expect(detectFramework(TEST_DIR)).toBeNull();
      });

      test('returns null for a directory with unrelated files', () => {
        makeFile('index.html', '<html></html>');
        makeFile('styles.css', 'body {}');
        expect(detectFramework(TEST_DIR)).toBeNull();
      });
    });
  });

  describe('detectSrcDir', () => {
    describe('sveltekit', () => {
      test('returns "src" when src/routes exists', () => {
        makeDir('src/routes');
        expect(detectSrcDir(TEST_DIR, 'sveltekit')).toBe('src');
      });

      test('returns "" when src/routes does not exist', () => {
        expect(detectSrcDir(TEST_DIR, 'sveltekit')).toBe('');
      });
    });

    describe('nextjs', () => {
      test('returns "src" when src/app exists', () => {
        makeDir('src/app');
        expect(detectSrcDir(TEST_DIR, 'nextjs')).toBe('src');
      });

      test('returns "src" when src/pages exists', () => {
        makeDir('src/pages');
        expect(detectSrcDir(TEST_DIR, 'nextjs')).toBe('src');
      });

      test('returns "" when neither src/app nor src/pages exist', () => {
        expect(detectSrcDir(TEST_DIR, 'nextjs')).toBe('');
      });
    });

    describe('other frameworks (nuxt, python, ts-lib)', () => {
      test('returns "src" when src/ directory exists (nuxt)', () => {
        makeDir('src');
        expect(detectSrcDir(TEST_DIR, 'nuxt')).toBe('src');
      });

      test('returns "" when src/ does not exist (nuxt)', () => {
        expect(detectSrcDir(TEST_DIR, 'nuxt')).toBe('');
      });

      test('returns "src" when src/ directory exists (python)', () => {
        makeDir('src');
        expect(detectSrcDir(TEST_DIR, 'python')).toBe('src');
      });

      test('returns "src" when src/ directory exists (ts-lib)', () => {
        makeDir('src');
        expect(detectSrcDir(TEST_DIR, 'ts-lib')).toBe('src');
      });
    });
  });

  describe('detectPackageManager', () => {
    test('detects bun via bun.lockb', () => {
      makeFile('bun.lockb', '');
      expect(detectPackageManager(TEST_DIR)).toBe('bun');
    });

    test('detects bun via bun.lock', () => {
      makeFile('bun.lock', '');
      expect(detectPackageManager(TEST_DIR)).toBe('bun');
    });

    test('detects pnpm via pnpm-lock.yaml', () => {
      makeFile('pnpm-lock.yaml', '');
      expect(detectPackageManager(TEST_DIR)).toBe('pnpm');
    });

    test('detects yarn via yarn.lock', () => {
      makeFile('yarn.lock', '');
      expect(detectPackageManager(TEST_DIR)).toBe('yarn');
    });

    test('defaults to npm when no lockfile present', () => {
      expect(detectPackageManager(TEST_DIR)).toBe('npm');
    });

    test('bun takes priority over pnpm when both lockfiles present', () => {
      makeFile('bun.lockb', '');
      makeFile('pnpm-lock.yaml', '');
      expect(detectPackageManager(TEST_DIR)).toBe('bun');
    });

    test('pnpm takes priority over yarn when both lockfiles present', () => {
      makeFile('pnpm-lock.yaml', '');
      makeFile('yarn.lock', '');
      expect(detectPackageManager(TEST_DIR)).toBe('pnpm');
    });
  });
});
