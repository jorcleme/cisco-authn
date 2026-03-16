/**
 * E2E tests for the Next.js authjs v5 scaffolding output.
 *
 * These tests scaffold a complete Next.js project into a temp directory and verify
 * the generated file tree, content patterns, and package.json mutations are all
 * correct for Auth.js v5 + Cisco OIDC integration.
 */
import { test, expect, describe, beforeAll, afterAll } from 'bun:test';
import { existsSync, mkdirSync, rmSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import type { AuthConfig } from '../src/types.js';
import { scaffold } from '../src/scaffolder.js';

const E2E_DIR = resolve(import.meta.dir, '.tmp-e2e-nextjs');

async function scaffoldProject(extraConfig: Partial<AuthConfig> = {}): Promise<string> {
  const destDir = join(E2E_DIR, `proj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  mkdirSync(destDir, { recursive: true });
  writeFileSync(
    join(destDir, 'package.json'),
    JSON.stringify(
      {
        name: 'e2e-test-app',
        version: '0.1.0',
        dependencies: {
          next: '16.0.0',
          react: '19.0.0',
          'react-dom': '19.0.0',
        },
      },
      null,
      2,
    ),
    'utf8',
  );

  const baseConfig: AuthConfig = {
    audience: 'workforce',
    provider: 'duo',
    appType: 'web-app',
    authFlow: 'auth-code-server',
    framework: 'nextjs',
  };

  await scaffold(
    {
      config: { ...baseConfig, ...extraConfig },
      projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'bun' },
      overwrite: true,
    },
    destDir,
  );

  return destDir;
}

describe('E2E: Next.js authjs v5 scaffolding', () => {
  let projectDir: string;

  beforeAll(async () => {
    mkdirSync(E2E_DIR, { recursive: true });
    projectDir = await scaffoldProject({
      credentials: {
        clientId: 'e2e-client-id',
        clientSecret: 'e2e-client-secret',
        discoveryUrl: 'https://sso.example.com/.well-known/openid-configuration',
      },
    });
  });

  afterAll(() => {
    if (existsSync(E2E_DIR)) {
      rmSync(E2E_DIR, { recursive: true, force: true });
    }
  });

  // ── File tree ───────────────────────────────────────────────────────────────

  describe('generated file tree', () => {
    test('src/auth.ts is generated', () => {
      expect(existsSync(join(projectDir, 'src', 'auth.ts'))).toBe(true);
    });

    test('src/middleware.ts is generated', () => {
      expect(existsSync(join(projectDir, 'src', 'middleware.ts'))).toBe(true);
    });

    test('src/proxy.ts is generated', () => {
      expect(existsSync(join(projectDir, 'src', 'proxy.ts'))).toBe(true);
    });

    test('src/types/next-auth.d.ts is generated', () => {
      expect(existsSync(join(projectDir, 'src', 'types', 'next-auth.d.ts'))).toBe(true);
    });

    test('src/lib/server/auth-guard.ts is generated', () => {
      expect(existsSync(join(projectDir, 'src', 'lib', 'server', 'auth-guard.ts'))).toBe(true);
    });

    test('src/lib/server/auth-utils.ts is generated', () => {
      expect(existsSync(join(projectDir, 'src', 'lib', 'server', 'auth-utils.ts'))).toBe(true);
    });

    test('src/lib/server/auth-flows/cisco-provider.ts is generated', () => {
      expect(
        existsSync(
          join(projectDir, 'src', 'lib', 'server', 'auth-flows', 'cisco-provider.ts'),
        ),
      ).toBe(true);
    });

    test('src/app/api/auth/[...nextauth]/route.ts is generated', () => {
      expect(
        existsSync(
          join(projectDir, 'src', 'app', 'api', 'auth', '[...nextauth]', 'route.ts'),
        ),
      ).toBe(true);
    });

    test('.env.local is generated', () => {
      expect(existsSync(join(projectDir, '.env.local'))).toBe(true);
    });

    test('.npmrc is generated', () => {
      expect(existsSync(join(projectDir, '.npmrc'))).toBe(true);
    });
  });

  // ── auth.ts content ─────────────────────────────────────────────────────────

  describe('src/auth.ts content (v5 API)', () => {
    let content: string;
    beforeAll(() => {
      content = readFileSync(join(projectDir, 'src', 'auth.ts'), 'utf8');
    });

    test('imports NextAuthConfig not NextAuthOptions', () => {
      expect(content).toContain('NextAuthConfig');
      expect(content).not.toContain('NextAuthOptions');
    });

    test('uses satisfies NextAuthConfig pattern', () => {
      expect(content).toContain('satisfies NextAuthConfig');
    });

    test('exports handlers, signIn, signOut, auth via NextAuth(config)', () => {
      expect(content).toContain('NextAuth(config)');
      expect(content).toContain('handlers');
      expect(content).toContain('signIn');
      expect(content).toContain('signOut');
    });

    test('includes trustHost: true', () => {
      expect(content).toContain('trustHost: true');
    });

    test('imports CiscoIdentity from cisco-provider', () => {
      expect(content).toContain('./lib/server/auth-flows/cisco-provider.js');
    });

    test('does not use authOptions (v4 pattern)', () => {
      expect(content).not.toContain('authOptions');
    });

    test('includes Cisco profile fields in jwt callback', () => {
      expect(content).toContain('firstName');
      expect(content).toContain('lastName');
      expect(content).toContain('groups');
    });
  });

  // ── middleware.ts content ────────────────────────────────────────────────────

  describe('src/middleware.ts content (v5 API)', () => {
    let content: string;
    beforeAll(() => {
      content = readFileSync(join(projectDir, 'src', 'middleware.ts'), 'utf8');
    });

    test('uses named export const middleware', () => {
      expect(content).toContain('export const middleware');
    });

    test('does not use default export', () => {
      expect(content).not.toContain('export default');
    });

    test('wraps auth() function', () => {
      expect(content).toContain('auth(');
    });

    test('has matcher config', () => {
      expect(content).toContain('matcher');
    });
  });

  // ── proxy.ts content ─────────────────────────────────────────────────────────

  describe('src/proxy.ts content', () => {
    let content: string;
    beforeAll(() => {
      content = readFileSync(join(projectDir, 'src', 'proxy.ts'), 'utf8');
    });

    test('re-exports auth from ./auth.js', () => {
      expect(content).toContain('./auth.js');
      expect(content).toContain('auth');
    });

    test('has matcher config', () => {
      expect(content).toContain('matcher');
    });
  });

  // ── next-auth.d.ts content ───────────────────────────────────────────────────

  describe('src/types/next-auth.d.ts content', () => {
    let content: string;
    beforeAll(() => {
      content = readFileSync(join(projectDir, 'src', 'types', 'next-auth.d.ts'), 'utf8');
    });

    test("augments 'next-auth' module", () => {
      expect(content).toContain("declare module 'next-auth'");
    });

    test("augments '@auth/core/jwt' (not next-auth/jwt)", () => {
      expect(content).toContain("declare module '@auth/core/jwt'");
      expect(content).not.toContain("declare module 'next-auth/jwt'");
    });

    test('declares all Cisco identity fields', () => {
      expect(content).toContain('firstName');
      expect(content).toContain('lastName');
      expect(content).toContain('groups');
      expect(content).toContain('accessToken');
      expect(content).toContain('idToken');
    });
  });

  // ── auth-utils.ts content ────────────────────────────────────────────────────

  describe('src/lib/server/auth-utils.ts content', () => {
    let content: string;
    beforeAll(() => {
      content = readFileSync(join(projectDir, 'src', 'lib', 'server', 'auth-utils.ts'), 'utf8');
    });

    test('exports getCurrentSession', () => {
      expect(content).toContain('getCurrentSession');
    });

    test('exports isAuthenticated', () => {
      expect(content).toContain('isAuthenticated');
    });

    test('imports auth from auth.js', () => {
      expect(content).toContain('auth');
    });
  });

  // ── .env.local content ───────────────────────────────────────────────────────

  describe('.env.local content', () => {
    let content: string;
    beforeAll(() => {
      content = readFileSync(join(projectDir, '.env.local'), 'utf8');
    });

    test('contains CISCO_CLIENT_ID with injected value', () => {
      expect(content).toContain('CISCO_CLIENT_ID=e2e-client-id');
    });

    test('contains CISCO_CLIENT_SECRET with injected value', () => {
      expect(content).toContain('CISCO_CLIENT_SECRET=e2e-client-secret');
    });

    test('contains CISCO_DISCOVERY_URL', () => {
      expect(content).toContain('CISCO_DISCOVERY_URL=');
    });

    test('contains AUTH_SECRET placeholder', () => {
      expect(content).toContain('AUTH_SECRET');
    });
  });

  // ── package.json mutations ───────────────────────────────────────────────────

  describe('package.json dependency mutations', () => {
    let pkg: { dependencies?: Record<string, string> };
    beforeAll(() => {
      pkg = JSON.parse(readFileSync(join(projectDir, 'package.json'), 'utf8'));
    });

    test('adds next-auth@^5.0.0-beta.25', () => {
      expect(pkg.dependencies?.['next-auth']).toBe('^5.0.0-beta.25');
    });

    test('adds @auth/core', () => {
      expect(pkg.dependencies?.['@auth/core']).toBeDefined();
    });

    test('preserves existing next version', () => {
      expect(pkg.dependencies?.['next']).toBe('16.0.0');
    });
  });

  // ── no unresolved template vars ──────────────────────────────────────────────

  describe('template variable resolution', () => {
    test('no {{VAR}} placeholders remain in any generated .ts file', () => {
      const unresolved: string[] = [];
      function walk(dir: string) {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const full = join(dir, entry.name);
          if (entry.isDirectory()) { walk(full); continue; }
          if (!entry.name.endsWith('.ts') && !entry.name.endsWith('.tsx')) continue;
          const txt = readFileSync(full, 'utf8');
          const matches = txt.match(/\{\{[A-Z_]+\}\}/g);
          if (matches) unresolved.push(`${full}: ${matches.join(', ')}`);
        }
      }
      walk(join(projectDir, 'src'));
      expect(unresolved).toEqual([]);
    });
  });

  // ── idempotency ───────────────────────────────────────────────────────────────

  describe('idempotency (overwrite=false)', () => {
    test('does not overwrite existing files when overwrite=false', async () => {
      const authTsPath = join(projectDir, 'src', 'auth.ts');
      const originalContent = readFileSync(authTsPath, 'utf8');

      // Write a sentinel value into the file
      writeFileSync(authTsPath, '// SENTINEL\n' + originalContent, 'utf8');

      await scaffold(
        {
          config: {
            audience: 'workforce',
            provider: 'duo',
            appType: 'web-app',
            authFlow: 'auth-code-server',
            framework: 'nextjs',
          },
          projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'bun' },
          overwrite: false,
        },
        projectDir,
      );

      const afterContent = readFileSync(authTsPath, 'utf8');
      expect(afterContent).toContain('// SENTINEL');
    });
  });
});
