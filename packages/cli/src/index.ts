import * as p from '@clack/prompts';
import { collectAuthConfig } from './prompts.js';
import { scaffold } from './scaffolder.js';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
const pkgPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'package.json');
const { version } = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version: string };

const INSTALL_CMD: Record<string, string> = {
  bun: 'bun add',
  pnpm: 'pnpm add',
  yarn: 'yarn add',
  npm: 'npm install',
};
const ADAPTER_PKG: Record<string, string | null> = {
  sveltekit: '@cisco/authkit-sveltekit',
  nextjs: '@cisco/authkit-nextjs',
  nuxt: '@cisco/authkit-nuxt',
  python: null,
  'ts-lib': null,
};

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--version') || args.includes('-v')) {
    console.log(version);
    process.exit(0);
  }
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`create-cisco-authkit v${version}`);
    console.log('Usage: npx create-cisco-authkit');
    console.log('       Run inside an existing project to add Cisco SSO auth.');
    process.exit(0);
  }

  const cwd = process.cwd();

  p.intro(`create-cisco-authkit v${version}`);

  const { config, projectInfo } = await collectAuthConfig(cwd);

  if (['nextjs', 'nuxt', 'python', 'ts-lib'].includes(projectInfo.framework)) {
    p.note(
      `${projectInfo.framework} support is Phase 2 — only auth config files will be written.\nSvelteKit has the full implementation.`,
      'Phase 2 Notice',
    );
  }
  const spinner = p.spinner();
  spinner.start('Writing auth files...');

  try {
    await scaffold({ config, projectInfo, overwrite: true }, cwd);
    spinner.stop('Auth files written');
  } catch (error) {
    spinner.stop('Failed to write auth files');
    p.log.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  const adapterPkg = ADAPTER_PKG[projectInfo.framework];
  const installCmd = INSTALL_CMD[projectInfo.packageManager] ?? 'npm install';

  const nextSteps = [
    adapterPkg ? `${installCmd} ${adapterPkg}` : null,
    'cp .env.example .env',
    '# Fill in your credentials in .env',
  ]
    .filter(Boolean)
    .join('\n');

  p.note(nextSteps, 'Next Steps');
  p.outro('Auth is wired. Read AUTH.md for CCI registration steps.');
}
main().catch((error) => {
  console.error(error);
  process.exit(1);
});
