import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import { existsSync, mkdirSync, rmSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import type { AuthConfig, ScaffoldOptions } from '../src/types.js';
import { resolveTemplatePaths, scaffold, directoryExists } from '../src/scaffolder.js';

const TEST_DIR = resolve(import.meta.dir, '.tmp-scaffold');

describe('scaffolder.ts', () => {
  beforeEach(() => {
    if (existsSync(TEST_DIR)) {
      rmSync(TEST_DIR, { recursive: true, force: true });
    }
    mkdirSync(TEST_DIR, { recursive: true });
  });

  afterEach(() => {
    if (existsSync(TEST_DIR)) {
      rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  describe('resolveTemplatePaths', () => {
    test('returns correct paths for SvelteKit + web-app (authjs)', () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'sveltekit',
      };

      const paths = resolveTemplatePaths(config);

      expect(paths.sharedDir).toContain('shared');
      expect(paths.frameworkBaseDir).toContain('frameworks/sveltekit/base/src');
      expect(paths.integrationFrameworkDir).toContain('integrations/authjs/sveltekit/src');
      expect(paths.integrationSharedDir).toContain('integrations/authjs/shared');
    });

    test('returns correct paths for Next.js + api (client-credentials-raw)', () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'okta',
        appType: 'api',
        authFlow: 'client-credentials',
        framework: 'nextjs',
      };

      const paths = resolveTemplatePaths(config);

      expect(paths.sharedDir).toContain('shared');
      expect(paths.frameworkBaseDir).toContain('frameworks/nextjs/base/src');
      expect(paths.integrationFrameworkDir).toContain('integrations/client-credentials-raw/nextjs/src');
      expect(paths.integrationSharedDir).toContain('integrations/client-credentials-raw/shared');
    });

    test('returns correct paths for SPA (oidc-client-ts)', () => {
      const config: AuthConfig = {
        audience: 'non-workforce',
        provider: 'non-workforce',
        appType: 'spa',
        authFlow: 'auth-code-pkce',
        framework: 'nuxt',
      };

      const paths = resolveTemplatePaths(config);

      expect(paths.sharedDir).toContain('shared');
      expect(paths.frameworkBaseDir).toContain('frameworks/nuxt/base/src');
      expect(paths.integrationFrameworkDir).toContain('integrations/oidc-client-ts/nuxt/src');
      expect(paths.integrationSharedDir).toContain('integrations/oidc-client-ts/shared');
    });
  });

  describe('directoryExists', () => {
    test('returns false for non-existent path', () => {
      const nonExistentPath = join(TEST_DIR, 'does-not-exist');
      expect(directoryExists(nonExistentPath)).toBe(false);
    });

    test('returns false for empty directory', () => {
      const emptyDir = join(TEST_DIR, 'empty');
      mkdirSync(emptyDir, { recursive: true });
      expect(directoryExists(emptyDir)).toBe(false);
    });

    test('returns true for non-empty directory', () => {
      const nonEmptyDir = join(TEST_DIR, 'non-empty');
      mkdirSync(nonEmptyDir, { recursive: true });
      writeFileSync(join(nonEmptyDir, 'test.txt'), 'content', 'utf8');
      expect(directoryExists(nonEmptyDir)).toBe(true);
    });

    test('returns true for directory with subdirectories', () => {
      const dirWithSubdirs = join(TEST_DIR, 'with-subdirs');
      mkdirSync(dirWithSubdirs, { recursive: true });
      mkdirSync(join(dirWithSubdirs, 'subdir'), { recursive: true });
      expect(directoryExists(dirWithSubdirs)).toBe(true);
    });
  });

  describe('scaffold', () => {
    test('creates expected file structure for SvelteKit + OIDC', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'sveltekit',
        credentials: {
          clientId: 'test-client-id',
          clientSecret: 'test-client-secret',
          discoveryUrl: 'https://test-discovery.example.com',
        },
      };

      const destDir = join(TEST_DIR, 'sveltekit-project');
      const options: ScaffoldOptions = {
        config,
        projectInfo: { framework: 'sveltekit', srcDir: 'src', packageManager: 'bun' },
        overwrite: false,
      };

      await scaffold(options, destDir);

      // Verify shared files exist
      expect(existsSync(join(destDir, 'AUTH.md'))).toBe(true);
      expect(existsSync(join(destDir, '.env.example'))).toBe(true);
      expect(existsSync(join(destDir, 'cisco-auth.config.ts'))).toBe(true);

      // package.json and .gitignore are NOT generated — integration tool, not scaffolder
      expect(existsSync(join(destDir, 'package.json'))).toBe(false);
      expect(existsSync(join(destDir, '.gitignore'))).toBe(false);

      // Verify .env was generated with credentials
      expect(existsSync(join(destDir, '.env'))).toBe(true);
      const envContent = readFileSync(join(destDir, '.env'), 'utf8');
      expect(envContent).toContain('CISCO_CLIENT_ID=test-client-id');
      expect(envContent).toContain('CISCO_CLIENT_SECRET=test-client-secret');
      expect(envContent).toContain('CISCO_DISCOVERY_URL=https://test-discovery.example.com');
      expect(envContent).toContain('CISCO_CALLBACK_PATH=/auth/callback');
      expect(envContent).toContain('CISCO_LOGOUT_PATH=/auth/logout');

      // authjs writes directly into src/ — no auth-flows/ utility file
      expect(existsSync(join(destDir, 'src', 'auth.ts'))).toBe(true);
      expect(existsSync(join(destDir, 'src', 'routes', 'auth', '[...all]', '+server.ts'))).toBe(true);

      // Verify framework base files exist (SvelteKit) under src/
      expect(existsSync(join(destDir, 'src', 'hooks.server.ts'))).toBe(true);
    });

    test('creates expected file structure for Next.js + Client Credentials', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'okta',
        appType: 'api',
        authFlow: 'client-credentials',
        framework: 'nextjs',
      };

      const destDir = join(TEST_DIR, 'nextjs-project');
      const options: ScaffoldOptions = {
        config,
        projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'npm' },
        overwrite: false,
      };

      await scaffold(options, destDir);

      expect(existsSync(join(destDir, 'AUTH.md'))).toBe(true);
      expect(existsSync(join(destDir, '.env.example'))).toBe(true);
      expect(existsSync(join(destDir, 'cisco-auth.config.ts'))).toBe(true);

      // package.json NOT generated
      expect(existsSync(join(destDir, 'package.json'))).toBe(false);

      const authFlowPath = join(destDir, 'src', 'lib', 'server', 'auth-flows', 'credentials-flow.ts');
      expect(existsSync(authFlowPath)).toBe(true);
    });

    test('does not generate .env when credentials not provided', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'sveltekit',
        // No credentials provided
      };

      const destDir = join(TEST_DIR, 'no-creds-project');
      const options: ScaffoldOptions = {
        config,
        projectInfo: { framework: 'sveltekit', srcDir: 'src', packageManager: 'bun' },
        overwrite: false,
      };

      await scaffold(options, destDir);

      // .env should NOT exist
      expect(existsSync(join(destDir, '.env'))).toBe(false);

      // But .env.example should exist
      expect(existsSync(join(destDir, '.env.example'))).toBe(true);
    });

    test('correctly substitutes variables in shared files', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'sveltekit',
      };

      const destDir = join(TEST_DIR, 'substitution-project');
      const options: ScaffoldOptions = {
        config,
        projectInfo: { framework: 'sveltekit', srcDir: 'src', packageManager: 'bun' },
        overwrite: false,
      };

      await scaffold(options, destDir);

      // Verify AUTH.md has substituted variables — PROJECT_NAME = basename(destDir)
      const authMdContent = readFileSync(join(destDir, 'AUTH.md'), 'utf8');
      expect(authMdContent).toContain('substitution-project');
      expect(authMdContent).not.toContain('{{PROJECT_NAME}}');

      // Verify cisco-auth.config.ts has substituted variables
      const configContent = readFileSync(join(destDir, 'cisco-auth.config.ts'), 'utf8');
      expect(configContent).toContain('Workforce');
      expect(configContent).toContain('auth-code-server');
      expect(configContent).toContain('sveltekit');
      expect(configContent).not.toContain('{{AUDIENCE_LABEL}}');
      expect(configContent).not.toContain('{{FLOW_LABEL}}');
      expect(configContent).not.toContain('{{FRAMEWORK_LABEL}}');
    });

    test('correctly substitutes variables in framework-specific files', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'sveltekit',
      };

      const destDir = join(TEST_DIR, 'framework-substitution-project');
      const options: ScaffoldOptions = {
        config,
        projectInfo: { framework: 'sveltekit', srcDir: 'src', packageManager: 'bun' },
        overwrite: false,
      };

      await scaffold(options, destDir);

      // Verify hooks.server.ts has substituted variables
      const hooksContent = readFileSync(join(destDir, 'src', 'hooks.server.ts'), 'utf8');
      expect(hooksContent).not.toContain('{{');
    });

    test('correctly substitutes variables in auth flow files', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'sveltekit',
        credentials: {
          clientId: 'flow-client-id',
          clientSecret: 'flow-client-secret',
        },
      };

      const destDir = join(TEST_DIR, 'auth-flow-substitution-project');
      const options: ScaffoldOptions = {
        config,
        projectInfo: { framework: 'sveltekit', srcDir: 'src', packageManager: 'bun' },
        overwrite: false,
      };

      await scaffold(options, destDir);

      // authjs: verify integration files have substituted variables
      const authTsContent = readFileSync(join(destDir, 'src', 'auth.ts'), 'utf8');
      expect(authTsContent).not.toContain('{{');
    });

    test('filters out .gitkeep files', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'sveltekit',
      };

      const destDir = join(TEST_DIR, 'gitkeep-project');
      const options: ScaffoldOptions = {
        config,
        projectInfo: { framework: 'sveltekit', srcDir: 'src', packageManager: 'bun' },
        overwrite: false,
      };

      await scaffold(options, destDir);

      // Recursively check that no .gitkeep files exist
      const findGitkeepFiles = (dir: string): string[] => {
        const results: string[] = [];
        const entries = readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = join(dir, entry.name);
          if (entry.isDirectory()) {
            results.push(...findGitkeepFiles(fullPath));
          } else if (entry.name === '.gitkeep') {
            results.push(fullPath);
          }
        }
        return results;
      };

      const gitkeepFiles = findGitkeepFiles(destDir);
      expect(gitkeepFiles.length).toBe(0);
    });

    test('creates nested directory structure correctly', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'sveltekit',
      };

      const destDir = join(TEST_DIR, 'nested-project');
      const options: ScaffoldOptions = {
        config,
        projectInfo: { framework: 'sveltekit', srcDir: 'src', packageManager: 'bun' },
        overwrite: false,
      };

      await scaffold(options, destDir);

      // authjs: verify integration src files are nested under src/ correctly
      expect(existsSync(join(destDir, 'src', 'auth.ts'))).toBe(true);
      expect(existsSync(join(destDir, 'src', 'routes', 'auth', '[...all]', '+server.ts'))).toBe(true);
    });

    test('handles all supported auth flows', async () => {
      const flows: Array<AuthConfig['authFlow']> = ['auth-code-server', 'auth-code-pkce', 'client-credentials', 'saml'];

      for (const authFlow of flows) {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'duo',
          appType: 'web-app',
          authFlow,
          framework: 'sveltekit',
        };

        const destDir = join(TEST_DIR, `${authFlow}-project`);
        const options: ScaffoldOptions = {
          config,
          projectInfo: { framework: 'sveltekit', srcDir: 'src', packageManager: 'bun' },
          overwrite: false,
        };

        await scaffold(options, destDir);

        // Verify cisco-auth.config.ts contains the correct flow label
        const configPath = join(destDir, 'cisco-auth.config.ts');
        expect(existsSync(configPath)).toBe(true);
        const configContent = readFileSync(configPath, 'utf8');
        expect(configContent).toContain(authFlow);

        rmSync(destDir, { recursive: true, force: true });
      }
    });

    test('handles partial credentials correctly', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'sveltekit',
        credentials: {
          clientId: 'partial-client-id',
          // clientSecret omitted
        },
      };

      const destDir = join(TEST_DIR, 'partial-creds-project');
      const options: ScaffoldOptions = {
        config,
        projectInfo: { framework: 'sveltekit', srcDir: 'src', packageManager: 'bun' },
        overwrite: false,
      };

      await scaffold(options, destDir);

      // .env should still be generated
      expect(existsSync(join(destDir, '.env'))).toBe(true);
      const envContent = readFileSync(join(destDir, '.env'), 'utf8');
      expect(envContent).toContain('CISCO_CLIENT_ID=partial-client-id');
      expect(envContent).toContain('CISCO_CLIENT_SECRET=your-client-secret'); // default value
    });

    test('handles Non-Workforce provider correctly', async () => {
      const config: AuthConfig = {
        audience: 'non-workforce',
        provider: 'non-workforce',
        appType: 'api',
        authFlow: 'client-credentials',
        framework: 'ts-lib',
        credentials: {
          clientId: 'nw-client-id',
          clientSecret: 'nw-client-secret',
        },
      };

      const destDir = join(TEST_DIR, 'non-workforce-project');
      const options: ScaffoldOptions = {
        config,
        projectInfo: { framework: 'ts-lib', srcDir: 'src', packageManager: 'bun' },
        overwrite: false,
      };

      await scaffold(options, destDir);

      // Verify cisco-auth.config.ts has Non-Workforce labels
      const configPath = join(destDir, 'cisco-auth.config.ts');
      const configContent = readFileSync(configPath, 'utf8');
      expect(configContent).toContain('Non-Workforce');

      // Verify .env uses correct endpoints
      const envContent = readFileSync(join(destDir, '.env'), 'utf8');
      expect(envContent).toContain('CISCO_CLIENT_ID=nw-client-id');
      expect(envContent).toContain('CISCO_CLIENT_SECRET=nw-client-secret');
      expect(envContent).toContain('CISCO_DISCOVERY_URL=https://id.cisco.com');
    });

    test('creates destination directory if it does not exist', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'sveltekit',
      };

      const destDir = join(TEST_DIR, 'deeply', 'nested', 'new', 'directory');
      const options: ScaffoldOptions = {
        config,
        projectInfo: { framework: 'sveltekit', srcDir: 'src', packageManager: 'bun' },
        overwrite: false,
      };

      expect(existsSync(destDir)).toBe(false);

      await scaffold(options, destDir);

      expect(existsSync(destDir)).toBe(true);
      // shared files land at root level
      expect(existsSync(join(destDir, 'cisco-auth.config.ts'))).toBe(true);
    });

    test('handles Okta provider with correct endpoints', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'okta',
        appType: 'api',
        authFlow: 'client-credentials',
        framework: 'nextjs',
        credentials: {
          clientId: 'okta-client-id',
          clientSecret: 'okta-client-secret',
          discoveryUrl: 'https://okta-custom-discovery.example.com',
        },
      };

      const destDir = join(TEST_DIR, 'okta-project');
      const options: ScaffoldOptions = {
        config,
        projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'npm' },
        overwrite: false,
      };

      await scaffold(options, destDir);

      // Verify cisco-auth.config.ts has Okta labels
      const configPath = join(destDir, 'cisco-auth.config.ts');
      const configContent = readFileSync(configPath, 'utf8');
      expect(configContent).toContain('Workforce Okta');

      // Verify .env uses Okta endpoints
      const envContent = readFileSync(join(destDir, '.env'), 'utf8');
      expect(envContent).toContain('CISCO_CLIENT_ID=okta-client-id');
      expect(envContent).toContain('CISCO_DISCOVERY_URL=https://okta-custom-discovery.example.com');
    });

    test('handles SAML auth flow correctly', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        integration: 'saml',
        authFlow: 'saml',
        framework: 'sveltekit',
      };

      const destDir = join(TEST_DIR, 'saml-project');
      const options: ScaffoldOptions = {
        config,
        projectInfo: { framework: 'sveltekit', srcDir: 'src', packageManager: 'bun' },
        overwrite: false,
      };

      await scaffold(options, destDir);

      // Verify cisco-auth.config.ts contains saml flow
      const configPath = join(destDir, 'cisco-auth.config.ts');
      const configContent = readFileSync(configPath, 'utf8');
      expect(configContent).toContain('saml');

      // Verify auth flow file for SAML exists
      const authFlowPath = join(destDir, 'src', 'lib', 'server', 'auth-flows', 'saml-flow.ts');
      expect(existsSync(authFlowPath)).toBe(true);
    });

    test('.env file has correct format', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'sveltekit',
        credentials: {
          clientId: 'format-client-id',
          clientSecret: 'format-client-secret',
          discoveryUrl: 'https://format-discovery.example.com',
        },
      };

      const destDir = join(TEST_DIR, 'env-format-project');
      const options: ScaffoldOptions = {
        config,
        projectInfo: { framework: 'sveltekit', srcDir: 'src', packageManager: 'bun' },
        overwrite: false,
      };

      await scaffold(options, destDir);

      const envContent = readFileSync(join(destDir, '.env'), 'utf8');

      // Verify .env format: KEY=VALUE\n
      const lines = envContent.trim().split('\n');
      expect(lines.length).toBeGreaterThanOrEqual(5); // At least 5 env vars

      // Verify each line has KEY=VALUE format
      for (const line of lines) {
        expect(line).toMatch(/^[A-Z_]+=.+$/);
      }

      // Verify specific keys exist
      expect(envContent).toContain('CISCO_CLIENT_ID=');
      expect(envContent).toContain('CISCO_CLIENT_SECRET=');
      expect(envContent).toContain('CISCO_DISCOVERY_URL=');
      expect(envContent).toContain('CISCO_CALLBACK_PATH=');
      expect(envContent).toContain('CISCO_LOGOUT_PATH=');
    });

    test('scaffold with srcDir="" places auth flow at root lib/', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'sveltekit',
      };

      const destDir = join(TEST_DIR, 'no-src-project');
      const options: ScaffoldOptions = {
        config,
        projectInfo: { framework: 'sveltekit', srcDir: '', packageManager: 'bun' },
        overwrite: false,
      };

      await scaffold(options, destDir);

      // authjs: integration files land at destDir/auth.ts when srcDir=''
      expect(existsSync(join(destDir, 'auth.ts'))).toBe(true);
      expect(existsSync(join(destDir, 'routes', 'auth', '[...all]', '+server.ts'))).toBe(true);
    });
  });
});
