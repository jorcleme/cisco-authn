import { cpSync, mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { processTemplateFile, buildTemplateVars } from './substitution.js';
import type { AuthConfig, ScaffoldOptions } from './types.js';
import { deriveIntegrationKey } from './types.js';

const TEMPLATES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'templates');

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
  substitutedExtensions = ['.ts', '.js', '.svelte', '.md', '.env', '.json', '.yaml', '.toml'],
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

function generateDotEnv(
  config: AuthConfig,
  destDir: string,
  vars: ReturnType<typeof buildTemplateVars>,
): void {
  if (!config.credentials) return;
  const content = [
      `CISCO_CLIENT_ID=${vars.CISCO_CLIENT_ID}`,
      `CISCO_CLIENT_SECRET=${vars.CISCO_CLIENT_SECRET}`,
      `CISCO_DISCOVERY_URL=${vars.CISCO_DISCOVERY_URL}`,
      `CISCO_CALLBACK_PATH=${vars.CISCO_CALLBACK_PATH}`,
      `CISCO_LOGOUT_PATH=${vars.CISCO_LOGOUT_PATH}`,
    ].join('\n') + '\n';
  writeFileSync(join(destDir, '.env'), content, 'utf8');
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

  generateDotEnv(config, absDestDir, vars);
}

export function directoryExists(dirPath: string): boolean {
  if (!existsSync(dirPath)) return false;
  return readdirSync(dirPath).length > 0;
}
