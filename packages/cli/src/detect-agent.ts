import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import type { Framework } from './types.js';

// ── Types ────────────────────────────────────────────────────────────────────

export interface ProjectSnapshot {
  /** Parsed package.json (dependencies + devDependencies only). */
  packageJson: { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  /** Flat list of files/dirs at the project root (max 2 levels deep). */
  fileTree: string[];
  /** Names of config files found at root. */
  configFiles: string[];
  /** Deduplicated list of significant dependency names. */
  keyDependencies: string[];
}

export interface AIDetectionResult {
  framework: Framework;
  reasoning: string;
  confidence: 'certain' | 'likely';
}

// ── Snapshot builder ─────────────────────────────────────────────────────────

const CONFIG_FILE_PATTERNS = [
  'svelte.config.js', 'svelte.config.ts', 'svelte.config.mjs',
  'next.config.js', 'next.config.ts', 'next.config.mjs',
  'react-router.config.ts', 'react-router.config.js',
  'app.config.ts', 'app.config.js',
  'vite.config.ts', 'vite.config.js',
  'tsconfig.json', 'tsconfig.app.json',
  'nuxt.config.ts', 'nuxt.config.js',
  'remix.config.js', 'remix.config.ts',
  'astro.config.mjs', 'astro.config.ts',
];

const FRAMEWORK_DEPS = [
  '@sveltejs/kit', 'svelte',
  'next',
  'react', 'react-dom',
  'react-router', 'react-router-dom',
  '@tanstack/react-router', '@tanstack/start', '@tanstack/react-start',
  'typescript',
  'vue', 'nuxt',
  'vite',
];

export function buildProjectSnapshot(cwd: string): ProjectSnapshot {
  const pkgPath = join(cwd, 'package.json');
  const packageJson = existsSync(pkgPath)
    ? JSON.parse(readFileSync(pkgPath, 'utf8')) as ProjectSnapshot['packageJson']
    : {};

  const allDeps = { ...packageJson.dependencies, ...packageJson.devDependencies };

  const fileTree: string[] = [];
  try {
    const root = readdirSync(cwd, { withFileTypes: true });
    for (const entry of root) {
      fileTree.push(entry.isDirectory() ? `${entry.name}/` : entry.name);
      if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
        try {
          const sub = readdirSync(join(cwd, entry.name), { withFileTypes: true });
          for (const s of sub.slice(0, 20)) {
            fileTree.push(`${entry.name}/${s.isDirectory() ? `${s.name}/` : s.name}`);
          }
        } catch {
          // skip unreadable subdirs
        }
      }
    }
  } catch {
    // skip unreadable root
  }

  const configFiles = CONFIG_FILE_PATTERNS.filter((f) => existsSync(join(cwd, f)));
  const keyDependencies = Object.keys(allDeps).filter((dep) =>
    FRAMEWORK_DEPS.some((known) => dep === known || dep.startsWith('@tanstack/')),
  );

  return { packageJson, fileTree, configFiles, keyDependencies };
}

// ── System prompt ─────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You are a JavaScript/TypeScript project analyzer. Your only job is to identify which frontend framework a project uses based on the project snapshot provided.

Supported frameworks (you MUST return exactly one of these identifiers):
- "sveltekit"     — SvelteKit (@sveltejs/kit, svelte.config.*)
- "nextjs"        — Next.js (next, next.config.*)
- "react-router"  — React Router v7 SSR framework mode (react-router.config.*, react-router v7+)
- "tanstack"      — TanStack Start (@tanstack/start, @tanstack/react-router, app.config.ts)
- "react-spa"     — Plain React SPA (react without a meta-framework, no SSR)
- "vanilla"       — Vanilla JS/TS project (TypeScript or plain JS, no React)

Rules:
1. If you see app.config.ts AND @tanstack/react-router or @tanstack/start → "tanstack"
2. If you see react-router.config.ts → "react-router"  
3. If react-router AND @tanstack/react-router are both present but no config files → "tanstack" (TanStack embeds its own router)
4. If only react-router/react-router-dom present with no @tanstack → "react-router"
5. If react is present but no meta-framework → "react-spa"
6. If no React, but TypeScript present → "vanilla"

Respond with ONLY valid JSON matching this schema:
{"framework": "<one of the 6 identifiers>", "reasoning": "<1-2 sentence explanation>", "confidence": "certain" | "likely"}`;

// ── Main export ───────────────────────────────────────────────────────────────

/**
 * Uses Claude to resolve ambiguous framework detection.
 * Called when code-based detection returns confidence === 'ambiguous' or 'likely'.
 *
 * Requires ANTHROPIC_API_KEY in the environment.
 * Returns null if the API key is missing or the request fails — callers must handle graceful degradation.
 */
export async function detectFrameworkWithAI(cwd: string): Promise<AIDetectionResult | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;

  let snapshot: ProjectSnapshot;
  try {
    snapshot = buildProjectSnapshot(cwd);
  } catch {
    return null;
  }

  const userMessage = `Project snapshot:

Config files found: ${snapshot.configFiles.length > 0 ? snapshot.configFiles.join(', ') : 'none'}

Key dependencies: ${snapshot.keyDependencies.length > 0 ? snapshot.keyDependencies.join(', ') : 'none'}

File tree (root + 1 level):
${snapshot.fileTree.slice(0, 60).join('\n')}

package.json dependencies:
${JSON.stringify({ dependencies: snapshot.packageJson.dependencies ?? {}, devDependencies: snapshot.packageJson.devDependencies ?? {} }, null, 2)}

Which framework is this project using?`;

  try {
    const client = new Anthropic({ apiKey });

    const message = await client.messages.create({
      model: 'claude-haiku-4-5',
      max_tokens: 256,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userMessage }],
    });

    const raw = message.content[0]?.type === 'text' ? message.content[0].text.trim() : '';

    // Strip markdown code fences if present
    const jsonStr = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();

    const parsed = JSON.parse(jsonStr) as Partial<AIDetectionResult>;

    const validFrameworks: Framework[] = ['sveltekit', 'nextjs', 'react-router', 'tanstack', 'react-spa', 'vanilla'];
    if (!parsed.framework || !validFrameworks.includes(parsed.framework)) return null;

    return {
      framework: parsed.framework,
      reasoning: parsed.reasoning ?? '',
      confidence: parsed.confidence === 'certain' ? 'certain' : 'likely',
    };
  } catch {
    // Network error, parse error, quota exceeded — all degrade gracefully
    return null;
  }
}
