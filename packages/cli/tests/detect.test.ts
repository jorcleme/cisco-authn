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
    describe('config file detection (certain confidence)', () => {
      test('detects sveltekit via svelte.config.js', () => {
        makeFile('svelte.config.js', 'export default {}');
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('sveltekit');
        expect(result?.confidence).toBe('certain');
      });

      test('detects sveltekit via svelte.config.ts', () => {
        makeFile('svelte.config.ts', 'export default {}');
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('sveltekit');
        expect(result?.confidence).toBe('certain');
      });

      test('detects sveltekit via svelte.config.mjs', () => {
        makeFile('svelte.config.mjs', 'export default {}');
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('sveltekit');
        expect(result?.confidence).toBe('certain');
      });

      test('detects nextjs via next.config.js', () => {
        makeFile('next.config.js', 'module.exports = {}');
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('nextjs');
        expect(result?.confidence).toBe('certain');
      });

      test('detects nextjs via next.config.ts', () => {
        makeFile('next.config.ts', 'export default {}');
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('nextjs');
        expect(result?.confidence).toBe('certain');
      });

      test('detects nextjs via next.config.mjs', () => {
        makeFile('next.config.mjs', 'export default {}');
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('nextjs');
        expect(result?.confidence).toBe('certain');
      });

      test('detects react-router via react-router.config.ts', () => {
        makeFile('react-router.config.ts', 'export default {}');
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('react-router');
        expect(result?.confidence).toBe('certain');
      });

      test('detects react-router via react-router.config.js', () => {
        makeFile('react-router.config.js', 'module.exports = {}');
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('react-router');
        expect(result?.confidence).toBe('certain');
      });

      test('detects tanstack via app.config.ts', () => {
        makeFile('app.config.ts', 'export default {}');
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('tanstack');
        expect(result?.confidence).toBe('certain');
      });

      test('detects tanstack via app.config.js', () => {
        makeFile('app.config.js', 'module.exports = {}');
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('tanstack');
        expect(result?.confidence).toBe('certain');
      });
    });

    describe('package.json dep fallback (likely confidence)', () => {
      test('detects sveltekit via @sveltejs/kit dep', () => {
        makeFile('package.json', JSON.stringify({ dependencies: { '@sveltejs/kit': '^2.0.0' } }));
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('sveltekit');
        expect(result?.confidence).toBe('likely');
      });

      test('detects nextjs via next dep', () => {
        makeFile('package.json', JSON.stringify({ dependencies: { next: '^14.0.0' } }));
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('nextjs');
        expect(result?.confidence).toBe('likely');
      });

      test('detects sveltekit via devDependencies', () => {
        makeFile('package.json', JSON.stringify({ devDependencies: { '@sveltejs/kit': '^2.0.0' } }));
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('sveltekit');
        expect(result?.confidence).toBe('likely');
      });

      test('detects tanstack via @tanstack/react-router dep', () => {
        makeFile('package.json', JSON.stringify({ dependencies: { '@tanstack/react-router': '^1.0.0', react: '^18.0.0' } }));
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('tanstack');
        expect(result?.confidence).toBe('likely');
      });

      test('detects tanstack via @tanstack/start dep', () => {
        makeFile('package.json', JSON.stringify({ dependencies: { '@tanstack/start': '^1.0.0', react: '^18.0.0' } }));
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('tanstack');
        expect(result?.confidence).toBe('likely');
      });

      test('detects react-router via react-router dep', () => {
        makeFile('package.json', JSON.stringify({ dependencies: { 'react-router': '^7.0.0', react: '^18.0.0' } }));
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('react-router');
        expect(result?.confidence).toBe('likely');
      });

      test('detects react-router via react-router-dom dep', () => {
        makeFile('package.json', JSON.stringify({ dependencies: { 'react-router-dom': '^6.0.0', react: '^18.0.0' } }));
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('react-router');
        expect(result?.confidence).toBe('likely');
      });

      test('detects react-spa when only react is present (no framework)', () => {
        makeFile('package.json', JSON.stringify({ dependencies: { react: '^18.0.0', 'react-dom': '^18.0.0' } }));
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('react-spa');
        expect(result?.confidence).toBe('likely');
      });

      test('detects vanilla via typescript dep', () => {
        makeFile('package.json', JSON.stringify({ devDependencies: { typescript: '^5.0.0' } }));
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('vanilla');
        expect(result?.confidence).toBe('likely');
      });

      test('detects vanilla via tsconfig.json presence', () => {
        makeFile('package.json', JSON.stringify({ dependencies: { lodash: '^4.0.0' } }));
        makeFile('tsconfig.json', '{"compilerOptions": {}}');
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('vanilla');
        expect(result?.confidence).toBe('likely');
      });

      test('returns null when package.json has no recognized deps', () => {
        makeFile('package.json', JSON.stringify({ dependencies: { express: '^4.0.0' } }));
        expect(detectFramework(TEST_DIR)).toBeNull();
      });
    });

    describe('ambiguous detection', () => {
      test('returns ambiguous when both @tanstack/react-router and react-router are present', () => {
        makeFile('package.json', JSON.stringify({
          dependencies: {
            '@tanstack/react-router': '^1.0.0',
            'react-router': '^7.0.0',
            react: '^18.0.0',
          },
        }));
        const result = detectFramework(TEST_DIR);
        expect(result?.confidence).toBe('ambiguous');
        expect(result?.signal).toContain('ambiguous');
      });
    });

    describe('config file takes priority over package.json', () => {
      test('svelte.config.js wins over next dep in package.json', () => {
        makeFile('svelte.config.js', 'export default {}');
        makeFile('package.json', JSON.stringify({ dependencies: { next: '^14.0.0' } }));
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('sveltekit');
        expect(result?.confidence).toBe('certain');
      });

      test('react-router.config.ts wins over tanstack dep in package.json', () => {
        makeFile('react-router.config.ts', 'export default {}');
        makeFile('package.json', JSON.stringify({ dependencies: { '@tanstack/react-router': '^1.0.0' } }));
        const result = detectFramework(TEST_DIR);
        expect(result?.framework).toBe('react-router');
        expect(result?.confidence).toBe('certain');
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

      test('returns "src" when src/routes does not exist (fallback)', () => {
        expect(detectSrcDir(TEST_DIR, 'sveltekit')).toBe('src');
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

      test('returns "" when root app exists', () => {
        makeDir('app');
        expect(detectSrcDir(TEST_DIR, 'nextjs')).toBe('');
      });

      test('returns "" when root pages exists', () => {
        makeDir('pages');
        expect(detectSrcDir(TEST_DIR, 'nextjs')).toBe('');
      });

      test('returns "src" when neither src/app nor src/pages exist (fallback)', () => {
        expect(detectSrcDir(TEST_DIR, 'nextjs')).toBe('src');
      });
    });

    describe('react-router', () => {
      test('returns "app" when app/ directory exists', () => {
        makeDir('app');
        expect(detectSrcDir(TEST_DIR, 'react-router')).toBe('app');
      });

      test('returns "src" when app/ does not exist', () => {
        expect(detectSrcDir(TEST_DIR, 'react-router')).toBe('src');
      });
    });

    describe('tanstack', () => {
      test('returns "app" when app/ directory exists', () => {
        makeDir('app');
        expect(detectSrcDir(TEST_DIR, 'tanstack')).toBe('app');
      });

      test('returns "src" when app/ does not exist', () => {
        expect(detectSrcDir(TEST_DIR, 'tanstack')).toBe('src');
      });
    });

    describe('react-spa and vanilla (default src/ logic)', () => {
      test('returns "src" when src/ directory exists (react-spa)', () => {
        makeDir('src');
        expect(detectSrcDir(TEST_DIR, 'react-spa')).toBe('src');
      });

      test('returns "" when src/ does not exist (react-spa)', () => {
        expect(detectSrcDir(TEST_DIR, 'react-spa')).toBe('');
      });

      test('returns "src" when src/ directory exists (vanilla)', () => {
        makeDir('src');
        expect(detectSrcDir(TEST_DIR, 'vanilla')).toBe('src');
      });

      test('returns "" when src/ does not exist (vanilla)', () => {
        expect(detectSrcDir(TEST_DIR, 'vanilla')).toBe('');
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
