import { existsSync, mkdirSync, rmSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, extname } from 'node:path';
import { scaffold } from '../src/scaffolder.js';
import type { AuthConfig, Framework, ScaffoldOptions } from '../src/types.js';

// ── Helpers ──────────────────────────────────────────────────────────────────

const SMOKE_TMP = resolve(import.meta.dir, '.tmp-e2e-smoke');
const CHECKED_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.svelte', '.md', '.json', '.toml', '.yaml', '.env']);

function allFiles(dir: string): string[] {
  const results: string[] = [];
  const walk = (d: string) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else {
        results.push(full);
      }
    }
  };
  if (existsSync(dir)) walk(dir);
  return results;
}

function findUnsubstituted(dir: string): string[] {
  const violations: string[] = [];
  for (const file of allFiles(dir)) {
    const ext = extname(file);
    const base = file.split('/').pop() ?? '';
    if (!CHECKED_EXTENSIONS.has(ext) && !base.startsWith('.env')) continue;
    const content = readFileSync(file, 'utf8');
    if (content.includes('{{')) {
      violations.push(`${file}: contains '{{' placeholder`);
    }
  }
  return violations;
}

// ── Scenario definitions ──────────────────────────────────────────────────────

interface SmokeScenario {
  framework: Framework;
  srcDir: string;
  config: AuthConfig;
  keyFiles: string[]; // Paths relative to destDir
}

const CREDENTIALS = {
  clientId: 'smoke-client-id',
  clientSecret: 'smoke-client-secret',
  discoveryUrl: 'https://smoke.example.com/.well-known/openid-configuration',
};

const SCENARIOS: SmokeScenario[] = [
  {
    framework: 'sveltekit',
    srcDir: 'src',
    config: {
      audience: 'workforce',
      provider: 'duo',
      appType: 'web-app',
      authFlow: 'auth-code-server',
      framework: 'sveltekit',
      credentials: CREDENTIALS,
    },
    keyFiles: [
      'src/auth.ts',
      'src/routes/auth/[...all]/+server.ts',
      'src/hooks.server.ts',
    ],
  },
  {
    framework: 'nextjs',
    srcDir: 'src',
    config: {
      audience: 'workforce',
      provider: 'okta',
      appType: 'web-app',
      authFlow: 'auth-code-server',
      framework: 'nextjs',
      credentials: CREDENTIALS,
    },
    keyFiles: [
      'src/auth.ts',
      'src/app/api/auth/[...nextauth]/route.ts',
      'src/middleware.ts',
    ],
  },
  {
    framework: 'react-router',
    srcDir: 'src',
    config: {
      audience: 'workforce',
      provider: 'okta',
      appType: 'web-app',
      authFlow: 'auth-code-server',
      framework: 'react-router',
      credentials: CREDENTIALS,
    },
    keyFiles: [
      'src/auth.server.ts',
      'src/routes/auth.$.tsx',
      'src/middleware/auth-guard.ts',
    ],
  },
  {
    framework: 'tanstack',
    srcDir: 'src',
    config: {
      audience: 'workforce',
      provider: 'okta',
      appType: 'web-app',
      authFlow: 'auth-code-server',
      framework: 'tanstack',
      credentials: CREDENTIALS,
    },
    keyFiles: [
      'src/auth.server.ts',
      'src/routes/api/auth/$.ts',
      'src/middleware/auth-guard.ts',
    ],
  },
  {
    framework: 'react-spa',
    srcDir: 'src',
    config: {
      audience: 'non-workforce',
      provider: 'non-workforce',
      appType: 'spa',
      authFlow: 'auth-code-pkce',
      framework: 'react-spa',
      credentials: {
        clientId: 'smoke-client-id',
        // No clientSecret — SPA is public client
        discoveryUrl: 'https://smoke.example.com/.well-known/openid-configuration',
      },
    },
    keyFiles: [
      'src/auth/oidc-config.ts',
      'src/auth/AuthProvider.tsx',
      'src/auth/useAuth.ts',
      'src/auth/AuthCallback.tsx',
      'src/components/ProtectedRoute.tsx',
    ],
  },
  {
    framework: 'vanilla',
    srcDir: 'src',
    config: {
      audience: 'non-workforce',
      provider: 'non-workforce',
      appType: 'spa',
      authFlow: 'auth-code-pkce',
      framework: 'vanilla',
      credentials: {
        clientId: 'smoke-client-id',
        // No clientSecret — SPA is public client
        discoveryUrl: 'https://smoke.example.com/.well-known/openid-configuration',
      },
    },
    keyFiles: [
      'src/auth/oidc-config.ts',
      'src/auth/auth-client.ts',
      'src/auth/auth-guard.ts',
      'src/pages/callback.ts',
    ],
  },
];

// ── Runner ───────────────────────────────────────────────────────────────────

interface SmokeResult {
  framework: Framework;
  status: 'PASS' | 'FAIL';
  filesGenerated: number;
  duration: number;
  failures: string[];
}

async function runScenario(scenario: SmokeScenario): Promise<SmokeResult> {
  const { framework, srcDir, config, keyFiles } = scenario;
  const destDir = join(SMOKE_TMP, framework);
  const start = Date.now();
  const failures: string[] = [];

  // Clean slate
  if (existsSync(destDir)) rmSync(destDir, { recursive: true, force: true });
  mkdirSync(destDir, { recursive: true });

  try {
    const options: ScaffoldOptions = {
      config,
      projectInfo: { framework, srcDir, packageManager: 'bun' },
      overwrite: true,
    };
    await scaffold(options, destDir);
  } catch (err) {
    failures.push(`scaffold() threw: ${err instanceof Error ? err.message : String(err)}`);
    return { framework, status: 'FAIL', filesGenerated: 0, duration: Date.now() - start, failures };
  }

  // 1. Key files exist
  for (const rel of keyFiles) {
    if (!existsSync(join(destDir, rel))) {
      failures.push(`Missing key file: ${rel}`);
    }
  }

  // 2. .env.local exists and has no {{VAR}} tokens
  const envLocalPath = join(destDir, '.env.local');
  if (config.credentials) {
    if (!existsSync(envLocalPath)) {
      failures.push('.env.local not generated');
    } else {
      const envContent = readFileSync(envLocalPath, 'utf8');
      if (envContent.includes('{{')) {
        failures.push('.env.local still contains unsubstituted {{VAR}} tokens');
      }
    }
  }

  const gitignorePath = join(destDir, '.gitignore');
  if (!existsSync(gitignorePath)) {
    failures.push('.gitignore not generated');
  } else {
    const gitignoreContent = readFileSync(gitignorePath, 'utf8');
    if (!gitignoreContent.includes('.env.local')) {
      failures.push('.gitignore does not contain .env.local');
    }
    if (!gitignoreContent.includes('.npmrc')) {
      failures.push('.gitignore does not contain .npmrc');
    }
  }

  const npmrcPath = join(destDir, '.npmrc');
  if (!existsSync(npmrcPath)) {
    failures.push('.npmrc not generated');
  } else {
    const npmrcContent = readFileSync(npmrcPath, 'utf8');
    if (!npmrcContent.includes('@cisco:registry=https://repo-art.cisco.com/artifactory/api/npm/npm-remote/')) {
      failures.push('.npmrc missing @cisco Artifactory registry entry');
    }
    if (!npmrcContent.includes('//repo-art.cisco.com/artifactory/api/npm/npm-remote/:_authToken={{CISCO_ARTIFACTORY_TOKEN}}')) {
      failures.push('.npmrc missing Artifactory token placeholder');
    }
  }

  const unsubstituted = findUnsubstituted(destDir);
  failures.push(...unsubstituted);

  const filesGenerated = allFiles(destDir).length;
  const duration = Date.now() - start;

  return {
    framework,
    status: failures.length === 0 ? 'PASS' : 'FAIL',
    filesGenerated,
    duration,
    failures,
  };
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  // Clean smoke tmp root
  if (existsSync(SMOKE_TMP)) rmSync(SMOKE_TMP, { recursive: true, force: true });
  mkdirSync(SMOKE_TMP, { recursive: true });

  console.log('');
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║         create-cisco-authkit  E2E Smoke Test                ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  console.log('');

  const results: SmokeResult[] = [];
  for (const scenario of SCENARIOS) {
    process.stdout.write(`  Running ${scenario.framework.padEnd(14)} ... `);
    const result = await runScenario(scenario);
    results.push(result);
    console.log(result.status === 'PASS' ? '✓ PASS' : '✗ FAIL');
  }

  console.log('');
  console.log('┌──────────────────┬────────┬────────────────┬──────────┐');
  console.log('│ Framework        │ Status │ Files          │ Time     │');
  console.log('├──────────────────┼────────┼────────────────┼──────────┤');
  for (const r of results) {
    const fw    = r.framework.padEnd(16);
    const st    = r.status.padEnd(6);
    const files = String(r.filesGenerated).padEnd(14);
    const dur   = `${r.duration}ms`.padEnd(8);
    console.log(`│ ${fw} │ ${st} │ ${files} │ ${dur} │`);
  }
  console.log('└──────────────────┴────────┴────────────────┴──────────┘');
  console.log('');

  // Print failures
  const failed = results.filter(r => r.status === 'FAIL');
  if (failed.length > 0) {
    console.log('Failures:');
    for (const r of failed) {
      console.log(`\n  ✗ ${r.framework}`);
      for (const f of r.failures) {
        console.log(`    - ${f}`);
      }
    }
    console.log('');

    // Cleanup on failure too
    rmSync(SMOKE_TMP, { recursive: true, force: true });
    process.exit(1);
  }

  // Cleanup on success
  rmSync(SMOKE_TMP, { recursive: true, force: true });

  const total = results.reduce((a, r) => a + r.duration, 0);
  console.log(`All ${results.length} frameworks passed. Total: ${total}ms`);
  console.log('');
}

await main();
