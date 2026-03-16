import { cpSync, mkdirSync, writeFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { processTemplateFile, buildTemplateVars } from './substitution.js';
import type { AuthConfig, ScaffoldOptions } from './types.js';
import { deriveIntegrationKey } from './types.js';
import { writeEnvLocal, ensureGitignore } from './lib/credential-store.js';

const TEMPLATES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'templates');

const ARTIFACTORY_REGISTRY = 'https://repo-art.cisco.com/artifactory/api/npm/npm-remote/';
const NPMRC_BLOCK_LINES = [
  `@cisco:registry=${ARTIFACTORY_REGISTRY}`,
  `//repo-art.cisco.com/artifactory/api/npm/npm-remote/:_authToken={{CISCO_ARTIFACTORY_TOKEN}}`,
  `//repo-art.cisco.com/artifactory/api/npm/npm-remote/:email={{CISCO_ARTIFACTORY_EMAIL}}`,
  '//repo-art.cisco.com/artifactory/api/npm/npm-remote/:always-auth=true',
];

const RUNTIME_DEPENDENCY_VERSIONS = {
  '@auth/core': '^0.34.3',
  '@auth/sveltekit': '^1.11.1',
  '@node-saml/node-saml': '^5.1.0',
  'next-auth': '^5.0.0-beta.25',
  'oidc-client-ts': '^3.4.1',
  'start-authjs': '^1.0.2',
} as const;

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toStringMap(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  const result: Record<string, string> = {};
  for (const [key, dependencyVersion] of Object.entries(value)) {
    if (typeof dependencyVersion === 'string') {
      result[key] = dependencyVersion;
    }
  }
  return result;
}

function sortDeps(deps: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(deps).sort(([left], [right]) => left.localeCompare(right)),
  );
}

function getRequiredDependencies(config: AuthConfig): Record<string, string> {
  const integrationKey = deriveIntegrationKey(config);

  if (integrationKey === 'client-credentials-raw') {
    return {};
  }

  if (integrationKey === 'oidc-client-ts') {
    return {
      'oidc-client-ts': RUNTIME_DEPENDENCY_VERSIONS['oidc-client-ts'],
    };
  }

  if (integrationKey === 'node-saml') {
    return {
      '@node-saml/node-saml': RUNTIME_DEPENDENCY_VERSIONS['@node-saml/node-saml'],
    };
  }

  const deps: Record<string, string> = {
    '@auth/core': RUNTIME_DEPENDENCY_VERSIONS['@auth/core'],
  };

  if (config.framework === 'nextjs') {
    deps['next-auth'] = RUNTIME_DEPENDENCY_VERSIONS['next-auth'];
  }

  if (config.framework === 'sveltekit') {
    deps['@auth/sveltekit'] = RUNTIME_DEPENDENCY_VERSIONS['@auth/sveltekit'];
  }

  if (config.framework === 'tanstack') {
    deps['start-authjs'] = RUNTIME_DEPENDENCY_VERSIONS['start-authjs'];
  }

  return deps;
}

function ensurePackageDependencies(dir: string, config: AuthConfig): void {
  const packageJsonPath = join(dir, 'package.json');
  if (!existsSync(packageJsonPath)) return;

  const raw = readFileSafe(packageJsonPath);
  if (!raw.trim()) return;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return;
  }

  if (!isRecord(parsed)) return;

  const requiredDependencies = getRequiredDependencies(config);
  if (Object.keys(requiredDependencies).length === 0) return;

  const existingDependencies = toStringMap(parsed.dependencies);
  const existingDevDependencies = toStringMap(parsed.devDependencies);

  let changed = false;
  for (const [dependencyName, dependencyVersion] of Object.entries(requiredDependencies)) {
    if (dependencyName in existingDependencies || dependencyName in existingDevDependencies) {
      continue;
    }
    existingDependencies[dependencyName] = dependencyVersion;
    changed = true;
  }

  if (!changed) return;

  parsed.dependencies = sortDeps(existingDependencies);
  writeFileSync(packageJsonPath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8');
}

function ensureNpmrc(dir: string): void {
  const npmrcPath = join(dir, '.npmrc');
  const block = NPMRC_BLOCK_LINES.join('\n') + '\n';

  if (!existsSync(npmrcPath)) {
    writeFileSync(npmrcPath, block, 'utf8');
    return;
  }

  const existing = readFileSafe(npmrcPath);
  const existingLines = existing.split('\n').map((line) => line.trim()).filter(Boolean);
  const missingLines = NPMRC_BLOCK_LINES.filter((line) => !existingLines.includes(line));
  if (missingLines.length === 0) return;

  const needsNewline = existing.length > 0 && !existing.endsWith('\n');
  const combined = `${existing}${needsNewline ? '\n' : ''}${missingLines.join('\n')}\n`;
  writeFileSync(npmrcPath, combined, 'utf8');
}

function readFileSafe(path: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
}

export function resolveTemplatePaths(config: AuthConfig): {
  sharedDir: string;
  /** templates/frameworks/{framework}/base/src — framework boilerplate (hooks, layout, etc.) */
  frameworkBaseDir: string;
  /** templates/integrations/{integrationKey}/{framework}/src — integration overlay for a specific framework */
  integrationFrameworkDir: string;
  /** templates/integrations/{integrationKey}/shared — integration utility files (shared across frameworks) */
  integrationSharedDir: string;
} {
  const integrationKey = deriveIntegrationKey(config);
  return {
    sharedDir: join(TEMPLATES_DIR, 'shared'),
    frameworkBaseDir: join(TEMPLATES_DIR, 'frameworks', config.framework, 'base', 'src'),
    integrationFrameworkDir: join(TEMPLATES_DIR, 'integrations', integrationKey, config.framework, 'src'),
    integrationSharedDir: join(TEMPLATES_DIR, 'integrations', integrationKey, 'shared'),
  };
}

function writeTemplateFile(
  srcFile: string,
  destFile: string,
  vars: ReturnType<typeof buildTemplateVars>,
  overwrite: boolean,
): void {
  if (existsSync(destFile) && !overwrite) return;
  mkdirSync(dirname(destFile), { recursive: true });
  writeFileSync(destFile, processTemplateFile(srcFile, vars), 'utf8');
}

function copyTemplateDir(
  srcDir: string,
  destDir: string,
  vars: ReturnType<typeof buildTemplateVars>,
  overwrite: boolean,
  substitutedExtensions = ['.ts', '.tsx', '.js', '.jsx', '.svelte', '.md', '.env', '.json', '.yaml', '.toml'],
): void {
  const walk = (src: string, dest: string) => {
    for (const entry of readdirSync(src, { withFileTypes: true })) {
      if (entry.name.endsWith('.gitkeep')) continue;
      const srcPath = join(src, entry.name);
      const destPath = join(dest, entry.name);
      if (entry.isDirectory()) {
        walk(srcPath, destPath);
      } else if (substitutedExtensions.some(ext => entry.name.endsWith(ext)) || entry.name.startsWith('.env')) {
        writeTemplateFile(srcPath, destPath, vars, overwrite);
      } else {
        mkdirSync(dest, { recursive: true });
        cpSync(srcPath, destPath);
      }
    }
  };
  walk(srcDir, destDir);
}

function generateEnvLocal(
  config: AuthConfig,
  destDir: string,
  vars: ReturnType<typeof buildTemplateVars>,
): void {
  if (!config.credentials) return;
  const envVars: Record<string, string> = {
    CISCO_CLIENT_ID: vars.CISCO_CLIENT_ID,
    CISCO_CLIENT_SECRET: vars.CISCO_CLIENT_SECRET,
    CISCO_DISCOVERY_URL: vars.CISCO_DISCOVERY_URL,
    CISCO_CALLBACK_PATH: vars.CISCO_CALLBACK_PATH,
    CISCO_LOGOUT_PATH: vars.CISCO_LOGOUT_PATH,
    ...(config.framework === 'nextjs' ? { AUTH_SECRET: '' } : {}),
  };
  writeEnvLocal(destDir, envVars);
}

export async function scaffold(options: ScaffoldOptions, destDir = process.cwd()): Promise<void> {
  const { config, projectInfo, overwrite } = options;
  const { srcDir } = projectInfo;
  const absDestDir = resolve(destDir);
  const paths = resolveTemplatePaths(config);
  const vars = buildTemplateVars(config, absDestDir);

  // Resolve target src directory once — used by all layers that write into the project's src/
  const targetSrcDir = srcDir ? join(absDestDir, srcDir) : absDestDir;

  // Layer 1: shared/ → project root (cisco-auth.config.ts, AUTH.md, .env.example, etc.)
  copyTemplateDir(paths.sharedDir, absDestDir, vars, overwrite);

  // Layer 2: frameworks/{framework}/base/src/ → target src dir (hooks, layout, lib boilerplate)
  if (existsSync(paths.frameworkBaseDir)) {
    copyTemplateDir(paths.frameworkBaseDir, targetSrcDir, vars, overwrite);
  }

  // Layer 3a: integrations/{integrationKey}/{framework}/src/ → target src dir (auth routes, auth config)
  // Auth.js owns its own routes — no separate auth-flows utility file needed for authjs.
  if (existsSync(paths.integrationFrameworkDir)) {
    copyTemplateDir(paths.integrationFrameworkDir, targetSrcDir, vars, overwrite);
  }

  // Layer 3b: integrations/{integrationKey}/shared/ → target src dir/lib/server/auth-flows/
  // Only node-saml and client-credentials-raw produce utility files here.
  if (existsSync(paths.integrationSharedDir)) {
    const authFlowsDestDir = join(targetSrcDir, 'lib', 'server', 'auth-flows');
    copyTemplateDir(paths.integrationSharedDir, authFlowsDestDir, vars, overwrite);
  }

  ensurePackageDependencies(absDestDir, config);
  generateEnvLocal(config, absDestDir, vars);
  ensureNpmrc(absDestDir);
  ensureGitignore(absDestDir, ['.env.local', '.npmrc']);
}

export function directoryExists(dirPath: string): boolean {
  if (!existsSync(dirPath)) return false;
  return readdirSync(dirPath).length > 0;
}
