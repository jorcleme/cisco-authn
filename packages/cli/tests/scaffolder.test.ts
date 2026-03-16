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
      framework: 'react-spa',
    };

    const paths = resolveTemplatePaths(config);

    expect(paths.sharedDir).toContain('shared');
    expect(paths.frameworkBaseDir).toContain('frameworks/react-spa/base/src');
    expect(paths.integrationFrameworkDir).toContain('integrations/oidc-client-ts/react-spa/src');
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

      // .gitignore IS now generated — scaffolder ensures .env.local is gitignored
      expect(existsSync(join(destDir, '.gitignore'))).toBe(true);
      const gitignoreContent = readFileSync(join(destDir, '.gitignore'), 'utf8');
      expect(gitignoreContent).toContain('.env.local');
      expect(gitignoreContent).toContain('.npmrc');

      expect(existsSync(join(destDir, '.npmrc'))).toBe(true);
      const npmrcContent = readFileSync(join(destDir, '.npmrc'), 'utf8');
      expect(npmrcContent).toContain('@cisco:registry=https://repo-art.cisco.com/artifactory/api/npm/npm-remote/');
      expect(npmrcContent).not.toContain('_authToken');
      expect(npmrcContent).not.toContain('always-auth');

      // Verify .env.local was generated with credentials
      expect(existsSync(join(destDir, '.env.local'))).toBe(true);
      const envContent = readFileSync(join(destDir, '.env.local'), 'utf8');
      expect(envContent).toContain('CISCO_CLIENT_ID=test-client-id');
      expect(envContent).toContain('CISCO_CLIENT_SECRET=test-client-secret');
      expect(envContent).toContain('CISCO_DISCOVERY_URL=https://test-discovery.example.com');
      expect(envContent).toContain('CISCO_CALLBACK_PATH=/auth/callback');
      expect(envContent).toContain('CISCO_LOGOUT_PATH=/auth/logout');

      // authjs writes directly into src/ — no auth-flows/ utility file
      expect(existsSync(join(destDir, 'src', 'auth.ts'))).toBe(true);
      expect(existsSync(join(destDir, 'src', 'routes', 'auth', '[...all]', '+server.ts'))).toBe(true);
      expect(existsSync(join(destDir, 'src', 'lib', 'server', 'auth-flows', 'cisco-provider.ts'))).toBe(true);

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

      // .env.local should NOT exist (no credentials), but .gitignore should still have entry
      expect(existsSync(join(destDir, '.env.local'))).toBe(false);

      expect(existsSync(join(destDir, '.npmrc'))).toBe(true);
      const npmrcContent = readFileSync(join(destDir, '.npmrc'), 'utf8');
      expect(npmrcContent).toContain('@cisco:registry=https://repo-art.cisco.com/artifactory/api/npm/npm-remote/');

      const gitignoreContent = readFileSync(join(destDir, '.gitignore'), 'utf8');
      expect(gitignoreContent).toContain('.npmrc');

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

      // .env.local should still be generated
      expect(existsSync(join(destDir, '.env.local'))).toBe(true);
      const envContent = readFileSync(join(destDir, '.env.local'), 'utf8');
      expect(envContent).toContain('CISCO_CLIENT_ID=partial-client-id');
      expect(envContent).toContain('CISCO_CLIENT_SECRET=your-client-secret'); // default value
    });

  test('handles Non-Workforce provider correctly', async () => {
    const config: AuthConfig = {
      audience: 'non-workforce',
      provider: 'non-workforce',
      appType: 'api',
      authFlow: 'client-credentials',
      framework: 'vanilla',
      credentials: {
        clientId: 'nw-client-id',
        clientSecret: 'nw-client-secret',
      },
    };

    const destDir = join(TEST_DIR, 'non-workforce-project');
    const options: ScaffoldOptions = {
      config,
      projectInfo: { framework: 'vanilla', srcDir: 'src', packageManager: 'bun' },
      overwrite: false,
    };

    await scaffold(options, destDir);

    // Verify cisco-auth.config.ts has Non-Workforce labels
    const configPath = join(destDir, 'cisco-auth.config.ts');
    const configContent = readFileSync(configPath, 'utf8');
    expect(configContent).toContain('Non-Workforce');

    // Verify .env.local uses correct endpoints
    const envContent = readFileSync(join(destDir, '.env.local'), 'utf8');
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

      // Verify .env.local uses Okta endpoints
      const envContent = readFileSync(join(destDir, '.env.local'), 'utf8');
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

    test('.env.local file has correct format', async () => {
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

      const envContent = readFileSync(join(destDir, '.env.local'), 'utf8');

      // Verify .env.local format: KEY=VALUE\n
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

    test('appends cisco registry block to existing .npmrc', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'sveltekit',
      };

      const destDir = join(TEST_DIR, 'existing-npmrc-project');
      mkdirSync(destDir, { recursive: true });
      writeFileSync(join(destDir, '.npmrc'), 'registry=https://registry.npmjs.org/\n', 'utf8');

      const options: ScaffoldOptions = {
        config,
        projectInfo: { framework: 'sveltekit', srcDir: 'src', packageManager: 'bun' },
        overwrite: false,
      };

      await scaffold(options, destDir);

      const npmrcContent = readFileSync(join(destDir, '.npmrc'), 'utf8');
      expect(npmrcContent).toContain('registry=https://registry.npmjs.org/');
      expect(npmrcContent).toContain('@cisco:registry=https://repo-art.cisco.com/artifactory/api/npm/npm-remote/');
    });

    test('does not duplicate cisco registry block in .npmrc', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'sveltekit',
      };

      const destDir = join(TEST_DIR, 'idempotent-npmrc-project');
      const options: ScaffoldOptions = {
        config,
        projectInfo: { framework: 'sveltekit', srcDir: 'src', packageManager: 'bun' },
        overwrite: false,
      };

      await scaffold(options, destDir);
      await scaffold(options, destDir);

      const npmrcContent = readFileSync(join(destDir, '.npmrc'), 'utf8');
      const registryMatches = npmrcContent.match(/@cisco:registry=/g);
      expect(registryMatches?.length).toBe(1);
    });

    test('removes stale generated Artifactory auth placeholders from existing .npmrc', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'sveltekit',
      };

      const destDir = join(TEST_DIR, 'sanitized-npmrc-project');
      mkdirSync(destDir, { recursive: true });
      writeFileSync(
        join(destDir, '.npmrc'),
        [
          'registry=https://registry.npmjs.org/',
          '@cisco:registry=https://repo-art.cisco.com/artifactory/api/npm/npm-remote/',
          '//repo-art.cisco.com/artifactory/api/npm/npm-remote/:_authToken={{CISCO_ARTIFACTORY_TOKEN}}',
          '//repo-art.cisco.com/artifactory/api/npm/npm-remote/:email={{CISCO_ARTIFACTORY_EMAIL}}',
          '//repo-art.cisco.com/artifactory/api/npm/npm-remote/:always-auth=true',
        ].join('\n'),
        'utf8',
      );

      await scaffold(
        {
          config,
          projectInfo: { framework: 'sveltekit', srcDir: 'src', packageManager: 'bun' },
          overwrite: false,
        },
        destDir,
      );

      const npmrcContent = readFileSync(join(destDir, '.npmrc'), 'utf8');
      expect(npmrcContent).toContain('registry=https://registry.npmjs.org/');
      expect(npmrcContent).toContain('@cisco:registry=https://repo-art.cisco.com/artifactory/api/npm/npm-remote/');
      expect(npmrcContent).not.toContain('_authToken');
      expect(npmrcContent).not.toContain(':email=');
      expect(npmrcContent).not.toContain('always-auth');
    });

    test('adds required auth dependencies to existing package.json for Next.js authjs flow', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'nextjs',
      };

      const destDir = join(TEST_DIR, 'nextjs-deps-project');
      mkdirSync(destDir, { recursive: true });
      writeFileSync(
        join(destDir, 'package.json'),
        JSON.stringify(
          {
            name: 'nextjs-deps-project',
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

      await scaffold(
        {
          config,
          projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'bun' },
          overwrite: true,
        },
        destDir,
      );

      const packageJson = JSON.parse(readFileSync(join(destDir, 'package.json'), 'utf8')) as {
        dependencies?: Record<string, string>;
      };

      expect(packageJson.dependencies?.['next-auth']).toBe('^5.0.0-beta.25');
      expect(packageJson.dependencies?.['@auth/core']).toBe('^0.34.3');
      expect(packageJson.dependencies?.next).toBe('16.0.0');

      const authTsContent = readFileSync(join(destDir, 'src', 'auth.ts'), 'utf8');
      expect(authTsContent).toContain("./lib/server/auth-flows/cisco-provider.js");
      expect(authTsContent).not.toContain('cookies:');

      expect(existsSync(join(destDir, 'src', 'proxy.ts'))).toBe(true);
      expect(existsSync(join(destDir, 'src', 'middleware.ts'))).toBe(false);

      const nextAuthTypesContent = readFileSync(
        join(destDir, 'src', 'types', 'next-auth.d.ts'),
        'utf8',
      );
      expect(nextAuthTypesContent).toContain("declare module 'next-auth'");
      expect(nextAuthTypesContent).toContain("declare module '@auth/core/jwt'");

      const providerContent = readFileSync(
        join(destDir, 'src', 'lib', 'server', 'auth-flows', 'cisco-provider.ts'),
        'utf8',
      );
      expect(providerContent).toContain("const OIDC_SCOPE = 'openid profile email';");
      expect(providerContent).toContain("const GROUPS_CLAIM = 'groups';");
    });

    test('threads custom OIDC claim mapping into generated cisco-provider template', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        integration: 'openid',
        authFlow: 'auth-code-server',
        framework: 'nextjs',
        oidcClaimMapping: {
          scopes: ['openid', 'profile', 'email', 'groups'],
          firstNameClaim: 'first_name',
          fullNameClaim: 'full_name',
          lastNameClaim: 'last_name',
          userNameClaim: 'user_name',
          emailClaim: 'mail',
          displayNameClaim: 'display_name_custom',
          memberOfClaim: 'member_of_custom',
          companyClaim: 'company_custom',
          telephoneNumberClaim: 'phone_custom',
          managerClaim: 'manager_custom',
          titleClaim: 'title_custom',
          groupsClaim: 'groups_custom',
          groupsFilter: 'eng-',
        },
      };

      const destDir = join(TEST_DIR, 'nextjs-custom-claims-project');
      await scaffold(
        {
          config,
          projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'bun' },
          overwrite: true,
        },
        destDir,
      );

      const providerContent = readFileSync(
        join(destDir, 'src', 'lib', 'server', 'auth-flows', 'cisco-provider.ts'),
        'utf8',
      );

      expect(providerContent).toContain("const OIDC_SCOPE = 'openid profile email groups';");
      expect(providerContent).toContain("const FIRST_NAME_CLAIM = 'first_name';");
      expect(providerContent).toContain("const FULL_NAME_CLAIM = 'full_name';");
      expect(providerContent).toContain("const LAST_NAME_CLAIM = 'last_name';");
      expect(providerContent).toContain("const USER_NAME_CLAIM = 'user_name';");
      expect(providerContent).toContain("const EMAIL_CLAIM = 'mail';");
      expect(providerContent).toContain("const GROUPS_CLAIM = 'groups_custom';");
      expect(providerContent).toContain("const GROUPS_FILTER = 'eng-';");
    });

    test('does not overwrite existing dependency versions in package.json', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'nextjs',
      };

      const destDir = join(TEST_DIR, 'nextjs-existing-deps-project');
      mkdirSync(destDir, { recursive: true });
      writeFileSync(
        join(destDir, 'package.json'),
        JSON.stringify(
          {
            name: 'nextjs-existing-deps-project',
            dependencies: {
              next: '16.0.0',
              react: '19.0.0',
              'react-dom': '19.0.0',
              'next-auth': '^4.0.0',
            },
          },
          null,
          2,
        ),
        'utf8',
      );

      await scaffold(
        {
          config,
          projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'bun' },
          overwrite: true,
        },
        destDir,
      );

      const packageJson = JSON.parse(readFileSync(join(destDir, 'package.json'), 'utf8')) as {
        dependencies?: Record<string, string>;
      };

      expect(packageJson.dependencies?.['next-auth']).toBe('^4.0.0');
      expect(packageJson.dependencies?.['@auth/core']).toBe('^0.34.3');
    });

    test('adds required auth dependencies to existing package.json for SvelteKit authjs flow', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'sveltekit',
      };

      const destDir = join(TEST_DIR, 'sveltekit-existing-deps-project');
      mkdirSync(destDir, { recursive: true });
      writeFileSync(
        join(destDir, 'package.json'),
        JSON.stringify(
          {
            name: 'sveltekit-existing-deps-project',
            dependencies: {
              '@sveltejs/kit': '^2.0.0',
            },
          },
          null,
          2,
        ),
        'utf8',
      );

      await scaffold(
        {
          config,
          projectInfo: { framework: 'sveltekit', srcDir: 'src', packageManager: 'bun' },
          overwrite: true,
        },
        destDir,
      );

      const packageJson = JSON.parse(readFileSync(join(destDir, 'package.json'), 'utf8')) as {
        dependencies?: Record<string, string>;
      };

      expect(packageJson.dependencies?.['@auth/core']).toBe('^0.34.3');
      expect(packageJson.dependencies?.['@auth/sveltekit']).toBe('^1.11.1');
    });

    test('adds required auth dependencies to existing package.json for TanStack authjs flow', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'duo',
        appType: 'web-app',
        authFlow: 'auth-code-server',
        framework: 'tanstack',
      };

      const destDir = join(TEST_DIR, 'tanstack-existing-deps-project');
      mkdirSync(destDir, { recursive: true });
      writeFileSync(
        join(destDir, 'package.json'),
        JSON.stringify(
          {
            name: 'tanstack-existing-deps-project',
            dependencies: {
              '@tanstack/react-start': '^1.0.0',
            },
          },
          null,
          2,
        ),
        'utf8',
      );

      await scaffold(
        {
          config,
          projectInfo: { framework: 'tanstack', srcDir: 'src', packageManager: 'bun' },
          overwrite: true,
        },
        destDir,
      );

      const packageJson = JSON.parse(readFileSync(join(destDir, 'package.json'), 'utf8')) as {
        dependencies?: Record<string, string>;
      };

      expect(packageJson.dependencies?.['@auth/core']).toBe('^0.34.3');
      expect(packageJson.dependencies?.['start-authjs']).toBe('^1.0.2');
    });

    test('adds required auth dependencies to existing package.json for oidc-client-ts flow', async () => {
      const config: AuthConfig = {
        audience: 'non-workforce',
        provider: 'non-workforce',
        appType: 'spa',
        authFlow: 'auth-code-pkce',
        framework: 'react-spa',
      };

      const destDir = join(TEST_DIR, 'react-spa-existing-deps-project');
      mkdirSync(destDir, { recursive: true });
      writeFileSync(
        join(destDir, 'package.json'),
        JSON.stringify(
          {
            name: 'react-spa-existing-deps-project',
            dependencies: {
              react: '^19.0.0',
            },
          },
          null,
          2,
        ),
        'utf8',
      );

      await scaffold(
        {
          config,
          projectInfo: { framework: 'react-spa', srcDir: 'src', packageManager: 'bun' },
          overwrite: true,
        },
        destDir,
      );

      const packageJson = JSON.parse(readFileSync(join(destDir, 'package.json'), 'utf8')) as {
        dependencies?: Record<string, string>;
      };

      expect(packageJson.dependencies?.['oidc-client-ts']).toBe('^3.4.1');
    });

    test('adds required auth dependencies to existing package.json for node-saml flow', async () => {
      const config: AuthConfig = {
        audience: 'workforce',
        provider: 'okta',
        appType: 'web-app',
        integration: 'saml',
        authFlow: 'saml',
        framework: 'nextjs',
      };

      const destDir = join(TEST_DIR, 'nextjs-saml-existing-deps-project');
      mkdirSync(destDir, { recursive: true });
      writeFileSync(
        join(destDir, 'package.json'),
        JSON.stringify(
          {
            name: 'nextjs-saml-existing-deps-project',
            dependencies: {
              next: '16.0.0',
            },
          },
          null,
          2,
        ),
        'utf8',
      );

      await scaffold(
        {
          config,
          projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'bun' },
          overwrite: true,
        },
        destDir,
      );

      const packageJson = JSON.parse(readFileSync(join(destDir, 'package.json'), 'utf8')) as {
        dependencies?: Record<string, string>;
      };

      expect(packageJson.dependencies?.['@node-saml/node-saml']).toBe('^5.1.0');
      expect(packageJson.dependencies?.next).toBe('16.0.0');
    });
  });
});

// ─── v5 upgrade tests ─────────────────────────────────────────────────────────
describe('Next.js authjs v5 upgrade', () => {
  const baseConfig: AuthConfig = {
    audience: 'workforce',
    provider: 'duo',
    appType: 'web-app',
    authFlow: 'auth-code-server',
    framework: 'nextjs',
  };

  async function scaffoldNextjs(extraConfig: Partial<AuthConfig> = {}, dir?: string) {
    const destDir = dir ?? join(TEST_DIR, `nextjs-v5-${Date.now()}`);
    mkdirSync(destDir, { recursive: true });
    writeFileSync(
      join(destDir, 'package.json'),
      JSON.stringify({ name: 'test-app', dependencies: { next: '16.0.0' } }, null, 2),
      'utf8',
    );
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

  // T1: auth.ts uses NextAuthConfig (not NextAuthOptions)
  test('T1: auth.ts imports NextAuthConfig, not NextAuthOptions', async () => {
    const destDir = await scaffoldNextjs();
    const content = readFileSync(join(destDir, 'src', 'auth.ts'), 'utf8');
    expect(content).toContain('NextAuthConfig');
    expect(content).not.toContain('NextAuthOptions');
  });

  // T2: auth.ts uses `config satisfies NextAuthConfig` pattern (not authOptions object)
  test('T2: auth.ts exports config with satisfies NextAuthConfig', async () => {
    const destDir = await scaffoldNextjs();
    const content = readFileSync(join(destDir, 'src', 'auth.ts'), 'utf8');
    expect(content).toContain('satisfies NextAuthConfig');
    expect(content).not.toContain('authOptions');
  });

  // T3: auth.ts exports handlers, signIn, signOut, auth destructured from NextAuth(config)
  test('T3: auth.ts destructures handlers/signIn/signOut/auth from NextAuth(config)', async () => {
    const destDir = await scaffoldNextjs();
    const content = readFileSync(join(destDir, 'src', 'auth.ts'), 'utf8');
    expect(content).toContain('handlers');
    expect(content).toContain('signIn');
    expect(content).toContain('signOut');
    expect(content).toContain('auth');
    expect(content).toContain('NextAuth(config)');
  });

  test('T4: middleware.ts is generated for Next 15 projects', async () => {
    const destDir = await scaffoldNextjs();
    writeFileSync(
      join(destDir, 'package.json'),
      JSON.stringify({ name: 'test-app', dependencies: { next: '15.4.0' } }, null, 2),
      'utf8',
    );
    await scaffold(
      {
        config: baseConfig,
        projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'bun' },
        overwrite: true,
      },
      destDir,
    );
    const content = readFileSync(join(destDir, 'src', 'middleware.ts'), 'utf8');
    expect(content).toContain('export const middleware');
    expect(content).not.toContain('export default');
    expect(existsSync(join(destDir, 'src', 'proxy.ts'))).toBe(false);
  });

  test('T5: middleware.ts wraps auth(...) call for Next 15 projects', async () => {
    const destDir = join(TEST_DIR, `nextjs-v5-next15-${Date.now()}`);
    mkdirSync(destDir, { recursive: true });
    writeFileSync(
      join(destDir, 'package.json'),
      JSON.stringify({ name: 'test-app', dependencies: { next: '15.4.0' } }, null, 2),
      'utf8',
    );
    await scaffold(
      {
        config: baseConfig,
        projectInfo: { framework: 'nextjs', srcDir: 'src', packageManager: 'bun' },
        overwrite: true,
      },
      destDir,
    );
    const content = readFileSync(join(destDir, 'src', 'middleware.ts'), 'utf8');
    expect(content).toContain('auth(');
  });

  test('T6: proxy.ts is generated for Next.js 16+ compatibility', async () => {
    const destDir = await scaffoldNextjs();
    expect(existsSync(join(destDir, 'src', 'proxy.ts'))).toBe(true);
    const content = readFileSync(join(destDir, 'src', 'proxy.ts'), 'utf8');
    expect(content).toContain('export { auth as proxy }');
    expect(existsSync(join(destDir, 'src', 'middleware.ts'))).toBe(false);
  });

  // T7: next-auth.d.ts uses @auth/core/jwt, not next-auth/jwt
  test('T7: next-auth.d.ts augments @auth/core/jwt not next-auth/jwt', async () => {
    const destDir = await scaffoldNextjs();
    const content = readFileSync(join(destDir, 'src', 'types', 'next-auth.d.ts'), 'utf8');
    expect(content).toContain("declare module '@auth/core/jwt'");
    expect(content).not.toContain("declare module 'next-auth/jwt'");
  });

  // T8: auth-utils.ts is generated in lib/server/
  test('T8: auth-utils.ts is generated in lib/server/', async () => {
    const destDir = await scaffoldNextjs();
    expect(existsSync(join(destDir, 'src', 'lib', 'server', 'auth-utils.ts'))).toBe(true);
    const content = readFileSync(join(destDir, 'src', 'lib', 'server', 'auth-utils.ts'), 'utf8');
    expect(content).toContain('getCurrentSession');
    expect(content).toContain('isAuthenticated');
  });

  // T9: auth-guard.ts still present and uses v5 auth() import
  test('T9: auth-guard.ts is generated and imports auth from correct path', async () => {
    const destDir = await scaffoldNextjs();
    expect(existsSync(join(destDir, 'src', 'lib', 'server', 'auth-guard.ts'))).toBe(true);
    const content = readFileSync(join(destDir, 'src', 'lib', 'server', 'auth-guard.ts'), 'utf8');
    expect(content).toContain('auth');
  });

  // T10: next-auth version is ^5.0.0-beta.25
  test('T10: package.json gets next-auth@^5.0.0-beta.25', async () => {
    const destDir = await scaffoldNextjs();
    const pkg = JSON.parse(readFileSync(join(destDir, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
    };
    expect(pkg.dependencies?.['next-auth']).toBe('^5.0.0-beta.25');
  });

  // T11: no unresolved {{VAR}} placeholders in any generated file
  test('T11: no unresolved {{VAR}} placeholders in generated files', async () => {
    const destDir = await scaffoldNextjs({
      credentials: {
        clientId: 'test-client-id',
        clientSecret: 'test-secret',
        discoveryUrl: 'https://example.com/.well-known/openid-configuration',
      },
    });
    const srcDir = join(destDir, 'src');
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
    walk(srcDir);
    expect(unresolved).toEqual([]);
  });

  test('T12: .env.local contains generated AUTH_SECRET when credentials provided', async () => {
    const destDir = await scaffoldNextjs({
      credentials: {
        clientId: 'test-client-id',
        clientSecret: 'test-secret',
        discoveryUrl: 'https://example.com/.well-known/openid-configuration',
      },
    });
    const envLocal = readFileSync(join(destDir, '.env.local'), 'utf8');
    expect(envLocal).toContain('AUTH_SECRET');
    expect(envLocal).not.toContain('AUTH_SECRET=\n');
  });

  test('T13: root app Next.js projects scaffold into the project root', async () => {
    const destDir = join(TEST_DIR, `nextjs-root-app-${Date.now()}`);
    mkdirSync(join(destDir, 'app'), { recursive: true });
    writeFileSync(
      join(destDir, 'package.json'),
      JSON.stringify({ name: 'root-app-test', dependencies: { next: '16.0.0' } }, null, 2),
      'utf8',
    );

    await scaffold(
      {
        config: baseConfig,
        projectInfo: { framework: 'nextjs', srcDir: '', packageManager: 'bun' },
        overwrite: true,
      },
      destDir,
    );

    expect(existsSync(join(destDir, 'auth.ts'))).toBe(true);
    expect(existsSync(join(destDir, 'app', 'api', 'auth', '[...nextauth]', 'route.ts'))).toBe(true);
    expect(existsSync(join(destDir, 'proxy.ts'))).toBe(true);
  });
});
