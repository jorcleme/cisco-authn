import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CopilotProvider } from './llm/providers/copilot-provider.js';
import type { Framework } from './types.js';

export interface ProjectSnapshot {
  packageJson: { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  fileTree: string[];
  configFiles: string[];
  keyDependencies: string[];
}

export interface AIDetectionResult {
  framework: Framework;
  reasoning: string;
  confidence: 'certain' | 'likely';
}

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

const SYSTEM_PROMPT = `You are a JavaScript/TypeScript project analyzer. Your only job is to identify which frontend framework a project uses based on the project snapshot provided.

Supported frameworks (you MUST return exactly one of these identifiers):
- "sveltekit"
- "nextjs"
- "react-router"
- "tanstack"
- "react-spa"
- "vanilla"

Rules:
1. If you see app.config.ts AND @tanstack/react-router or @tanstack/start -> "tanstack"
2. If you see react-router.config.ts -> "react-router"
3. If react-router AND @tanstack/react-router are both present but no config files -> "tanstack"
4. If only react-router/react-router-dom present with no @tanstack -> "react-router"
5. If react is present but no meta-framework -> "react-spa"
6. If no React, but TypeScript present -> "vanilla"

Respond with ONLY valid JSON matching this schema:
{"framework": "<one of the 6 identifiers>", "reasoning": "<1-2 sentence explanation>", "confidence": "certain" | "likely"}`;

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
        }
      }
    }
  } catch {
  }

  const configFiles = CONFIG_FILE_PATTERNS.filter((f) => existsSync(join(cwd, f)));
  const keyDependencies = Object.keys(allDeps).filter((dep) =>
    FRAMEWORK_DEPS.some((known) => dep === known || dep.startsWith('@tanstack/')),
  );

  return { packageJson, fileTree, configFiles, keyDependencies };
}

export async function detectFrameworkWithAI(
  cwd: string,
  copilotToken: string | null,
): Promise<AIDetectionResult | null> {
  if (!copilotToken) return null;

  let snapshot: ProjectSnapshot;
  try {
    snapshot = buildProjectSnapshot(cwd);
  } catch {
    return null;
  }

  const llmClient = new CopilotProvider(copilotToken);
  const userMessage = `Project snapshot:

Config files found: ${snapshot.configFiles.length > 0 ? snapshot.configFiles.join(', ') : 'none'}

Key dependencies: ${snapshot.keyDependencies.length > 0 ? snapshot.keyDependencies.join(', ') : 'none'}

File tree (root + 1 level):
${snapshot.fileTree.slice(0, 60).join('\n')}

package.json dependencies:
${JSON.stringify({ dependencies: snapshot.packageJson.dependencies ?? {}, devDependencies: snapshot.packageJson.devDependencies ?? {} }, null, 2)}

Which framework is this project using?`;

  try {
    const response = await llmClient.complete({
      model: 'gpt-5.3-codex',
      max_tokens: 512,
      system: SYSTEM_PROMPT,
      tools: [],
      messages: [{ role: 'user', content: userMessage }],
    });

    const raw = response.content
      .filter((block) => block.type === 'text')
      .map((block) => block.text ?? '')
      .join('\n')
      .trim();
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
    return null;
  }
}
