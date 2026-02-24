import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DetectedFramework, Framework, PackageManager } from './types.js';

export function detectFramework(cwd: string): DetectedFramework {
  if (
    existsSync(join(cwd, 'svelte.config.js')) ||
    existsSync(join(cwd, 'svelte.config.ts')) ||
    existsSync(join(cwd, 'svelte.config.mjs'))
  ) return 'sveltekit';

  if (
    existsSync(join(cwd, 'next.config.js')) ||
    existsSync(join(cwd, 'next.config.ts')) ||
    existsSync(join(cwd, 'next.config.mjs'))
  ) return 'nextjs';

  if (
    existsSync(join(cwd, 'nuxt.config.ts')) ||
    existsSync(join(cwd, 'nuxt.config.js')) ||
    existsSync(join(cwd, 'nuxt.config.mjs'))
  ) return 'nuxt';

  if (existsSync(join(cwd, 'pyproject.toml'))) {
    const content = readFileSync(join(cwd, 'pyproject.toml'), 'utf8');
    if (content.includes('fastapi') || content.includes('flask')) return 'python';
  }

  const pkgPath = join(cwd, 'package.json');
  if (existsSync(pkgPath)) {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
    if (allDeps['@sveltejs/kit']) return 'sveltekit';
    if (allDeps['next']) return 'nextjs';
    if (allDeps['nuxt']) return 'nuxt';
  }

  return null;
}

export function detectSrcDir(cwd: string, framework: Framework): string {
  if (framework === 'sveltekit') {
    return existsSync(join(cwd, 'src', 'routes')) ? 'src' : '';
  }
  if (framework === 'nextjs') {
    return existsSync(join(cwd, 'src', 'app')) || existsSync(join(cwd, 'src', 'pages'))
      ? 'src'
      : '';
  }
  return existsSync(join(cwd, 'src')) ? 'src' : '';
}

export function detectPackageManager(cwd: string): PackageManager {
  if (existsSync(join(cwd, 'bun.lockb')) || existsSync(join(cwd, 'bun.lock'))) return 'bun';
  if (existsSync(join(cwd, 'pnpm-lock.yaml'))) return 'pnpm';
  if (existsSync(join(cwd, 'yarn.lock'))) return 'yarn';
  return 'npm';
}
