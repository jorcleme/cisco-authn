import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { resolveOutputMode } from './utils/output.js';
import { runInstallCommand } from './commands/install.js';
import type { AppType, Audience, DuoEnvironment, Framework, Provider } from './types.js';
import { runEnvAddCommand } from './commands/env/add.js';
import { runEnvSwitchCommand } from './commands/env/switch.js';
import { runEnvListCommand } from './commands/env/list.js';
import { runEnvRemoveCommand } from './commands/env/remove.js';

const installBuilder = (commandYargs: any) =>
  commandYargs
    .option('framework', {
      type: 'string',
      choices: ['nextjs', 'sveltekit', 'react-router', 'tanstack', 'react-spa', 'vanilla'],
      describe: 'Target framework (skips detection prompt)',
    })
    .option('client-id', { type: 'string', describe: 'OIDC Client ID' })
    .option('client-secret', { type: 'string', describe: 'OIDC Client Secret' })
    .option('discovery-url', { type: 'string', describe: 'OIDC Discovery URL' })
    .option('audience', {
      type: 'string',
      choices: ['workforce', 'non-workforce'],
      describe: 'User audience',
    })
    .option('provider', {
      type: 'string',
      choices: ['duo', 'okta', 'non-workforce'],
      describe: 'Identity provider',
    })
    .option('app-type', {
      type: 'string',
      choices: ['web-app', 'spa', 'api', 'native'],
      describe: 'Application type',
    })
    .option('duo-env', {
      type: 'string',
      choices: ['non-prod', 'prod'],
      describe: 'Duo environment',
    })
    .option('model', {
      type: 'string',
      describe: 'LLM model override for auth agent (e.g. gpt-5.3-codex, gpt-4o)',
    })
    .option('yes', {
      alias: 'y',
      type: 'boolean',
      default: false,
      describe: 'Auto-confirm all prompts',
    });

interface InstallArgv {
  json?: boolean;
  framework?: Framework;
  clientId?: string;
  clientSecret?: string;
  discoveryUrl?: string;
  audience?: Audience;
  provider?: Provider;
  appType?: AppType;
  duoEnv?: DuoEnvironment;
  model?: string;
  yes?: boolean;
}

const pkgPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'package.json');
const { version } = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version: string };

async function main() {
  await yargs(hideBin(process.argv))
    .scriptName('create-cisco-authn')
    .usage('$0 <command> [options]')
    .option('json', {
      type: 'boolean',
      default: false,
      describe: 'Emit machine-readable NDJSON output (auto-detected when stdout is piped)',
      global: true,
    })
    .version(version)
    .command(
      '$0',
      'Install Cisco auth into current project',
      installBuilder,
      async (argv) => {
        const parsed = argv as InstallArgv;
        resolveOutputMode(Boolean(argv.json));
        await runInstallCommand({
          json: Boolean(parsed.json),
          intro: true,
          framework: parsed.framework,
          clientId: parsed.clientId,
          clientSecret: parsed.clientSecret,
          discoveryUrl: parsed.discoveryUrl,
          audience: parsed.audience,
          provider: parsed.provider,
          appType: parsed.appType,
          duoEnvironment: parsed.duoEnv,
          model: parsed.model,
          yes: Boolean(parsed.yes),
        });
      },
    )
    .command(
      'install',
      'Install Cisco auth into current project',
      installBuilder,
      async (argv) => {
        const parsed = argv as InstallArgv;
        resolveOutputMode(Boolean(argv.json));
        await runInstallCommand({
          json: Boolean(parsed.json),
          intro: true,
          framework: parsed.framework,
          clientId: parsed.clientId,
          clientSecret: parsed.clientSecret,
          discoveryUrl: parsed.discoveryUrl,
          audience: parsed.audience,
          provider: parsed.provider,
          appType: parsed.appType,
          duoEnvironment: parsed.duoEnv,
          model: parsed.model,
          yes: Boolean(parsed.yes),
        });
      },
    )
    .command(
      'env <subcommand>',
      'Manage named environments',
      (commandYargs) =>
        commandYargs
          .command(
            'add [name]',
            'Add a named environment',
            (sub) => sub.positional('name', { type: 'string' }),
            async (argv) => {
              resolveOutputMode(Boolean(argv.json));
              await runEnvAddCommand(argv.name ? String(argv.name) : undefined);
            },
          )
          .command(
            'switch <name>',
            'Switch active environment',
            (sub) => sub.positional('name', { type: 'string', demandOption: true }),
            async (argv) => {
              resolveOutputMode(Boolean(argv.json));
              await runEnvSwitchCommand(String(argv.name));
            },
          )
          .command(
            'list',
            'List configured environments',
            () => {},
            async (argv) => {
              resolveOutputMode(Boolean(argv.json));
              await runEnvListCommand();
            },
          )
          .command(
            'remove <name>',
            'Remove a named environment',
            (sub) => sub.positional('name', { type: 'string', demandOption: true }),
            async (argv) => {
              resolveOutputMode(Boolean(argv.json));
              await runEnvRemoveCommand(String(argv.name));
            },
          )
          .demandCommand(1, 'Specify an env subcommand: add, switch, list, remove'),
      () => {},
    )
    .strict()
    .help()
    .parseAsync();
}
main().catch((error) => {
  console.error(error);
  process.exit(1);
});
