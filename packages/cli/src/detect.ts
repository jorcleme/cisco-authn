import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DetectedFramework, Framework, PackageManager } from './types.js';
import { getFrameworkConfig } from './lib/framework-config.js';

export type DetectionConfidence = 'certain' | 'likely' | 'ambiguous';

export interface DetectionResult {
  framework: Framework;
  confidence: DetectionConfidence;
  /** Human-readable signal that triggered the detection. Used by AI agent context. */
  signal: string;
}

/**
 * Code-based framework detection using config file presence and package.json deps.
 * Returns null when no framework can be identified at all.
 *
 * Confidence levels:
 *   'certain'   — canonical config file present (svelte.config.*, next.config.*, etc.)
 *   'likely'    — framework dep found in package.json but no config file
 *   'ambiguous' — overlapping signals (e.g. both react-router and @tanstack/react-router)
 */
export function detectFramework(cwd: string): DetectionResult | null {
  // ── Config-file signals (certain) ─────────────────────────────────────────

  if (
    existsSync(join(cwd, 'svelte.config.js')) ||
    existsSync(join(cwd, 'svelte.config.ts')) ||
    existsSync(join(cwd, 'svelte.config.mjs'))
  ) return { framework: 'sveltekit', confidence: 'certain', signal: 'svelte.config.* found' };

  if (
    existsSync(join(cwd, 'next.config.js')) ||
    existsSync(join(cwd, 'next.config.ts')) ||
    existsSync(join(cwd, 'next.config.mjs'))
  ) return { framework: 'nextjs', confidence: 'certain', signal: 'next.config.* found' };

  // React Router v7 uses react-router.config.ts (framework mode)
  if (
    existsSync(join(cwd, 'react-router.config.ts')) ||
    existsSync(join(cwd, 'react-router.config.js'))
  ) return { framework: 'react-router', confidence: 'certain', signal: 'react-router.config.* found' };

  // TanStack Start uses app.config.ts (Vinxi-based)
  if (
    existsSync(join(cwd, 'app.config.ts')) ||
    existsSync(join(cwd, 'app.config.js'))
  ) return { framework: 'tanstack', confidence: 'certain', signal: 'app.config.ts (TanStack Start) found' };

  // ── package.json dep signals ───────────────────────────────────────────────

  const pkgPath = join(cwd, 'package.json');
  if (!existsSync(pkgPath)) return null;

  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };

  if (allDeps['@sveltejs/kit']) return { framework: 'sveltekit', confidence: 'likely', signal: '@sveltejs/kit in deps' };
  if (allDeps['next']) return { framework: 'nextjs', confidence: 'likely', signal: 'next in deps' };

  const hasTanstack = Boolean(allDeps['@tanstack/react-router'] || allDeps['@tanstack/start'] || allDeps['@tanstack/react-start']);
  const hasReactRouter = Boolean(allDeps['react-router'] || allDeps['react-router-dom']);
  const hasReact = Boolean(allDeps['react']);

  // Ambiguous: both TanStack router and React Router present
  if (hasTanstack && hasReactRouter) {
    return { framework: 'react-router', confidence: 'ambiguous', signal: 'both @tanstack/react-router and react-router found — ambiguous' };
  }

  if (hasTanstack) return { framework: 'tanstack', confidence: 'likely', signal: '@tanstack/react-router or @tanstack/start in deps' };
  if (hasReactRouter) return { framework: 'react-router', confidence: 'likely', signal: 'react-router in deps' };

  // Plain React without a meta-framework — treat as react-spa
  if (hasReact) return { framework: 'react-spa', confidence: 'likely', signal: 'react in deps (no framework detected)' };

  // TypeScript or JavaScript project with no React — treat as vanilla
  if (allDeps['typescript'] || existsSync(join(cwd, 'tsconfig.json'))) {
    return { framework: 'vanilla', confidence: 'likely', signal: 'TypeScript project, no framework detected' };
  }

  return null;
}

export function detectSrcDir(cwd: string, framework: Framework): string {
  const config = getFrameworkConfig(framework);
  for (const probe of config.srcDir.probes) {
    if (existsSync(join(cwd, probe.path))) {
      return probe.result;
    }
  }
  return config.srcDir.fallback;
}

export function detectPackageManager(cwd: string): PackageManager {
  if (existsSync(join(cwd, 'bun.lockb')) || existsSync(join(cwd, 'bun.lock'))) return 'bun';
  if (existsSync(join(cwd, 'pnpm-lock.yaml'))) return 'pnpm';
  if (existsSync(join(cwd, 'yarn.lock'))) return 'yarn';
  return 'npm';
}
