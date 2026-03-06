import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { resolveOutputMode } from './utils/output.js';
import { runInstallCommand } from './commands/install.js';
import { runEnvAddCommand } from './commands/env/add.js';
import { runEnvSwitchCommand } from './commands/env/switch.js';
import { runEnvListCommand } from './commands/env/list.js';
import { runEnvRemoveCommand } from './commands/env/remove.js';
const pkgPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'package.json');
const { version } = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version: string };

async function main() {
  await yargs(hideBin(process.argv))
    .scriptName('create-cisco-authkit')
    .usage('$0 <command> [options]')
    .option('json', {
      type: 'boolean',
      default: false,
      describe: 'Emit machine-readable JSON output',
      global: true,
    })
    .version(version)
    .command(
      '$0',
      'Install Cisco auth into current project',
      () => {},
      async (argv) => {
        resolveOutputMode(Boolean(argv.json));
        await runInstallCommand({ json: Boolean(argv.json), intro: true });
      },
    )
    .command(
      'install',
      'Install Cisco auth into current project',
      () => {},
      async (argv) => {
        resolveOutputMode(Boolean(argv.json));
        await runInstallCommand({ json: Boolean(argv.json), intro: true });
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
