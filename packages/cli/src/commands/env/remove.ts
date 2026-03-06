import * as p from '@clack/prompts';
import { envStore } from '../../lib/env-store.js';
import { isJsonMode, logJson } from '../../utils/output.js';

function now() {
  return new Date().toISOString();
}

export async function runEnvRemoveCommand(name: string): Promise<void> {
  const resolvedName = String(name).trim();
  if (!resolvedName) {
    throw new Error('Environment name is required');
  }

  const active = await envStore.getActive();
  if (active === resolvedName) {
    throw new Error(`Cannot remove active environment '${resolvedName}'. Switch first.`);
  }

  const env = await envStore.get(resolvedName);
  if (!env) {
    throw new Error(`Environment '${resolvedName}' not found`);
  }

  if (!isJsonMode()) {
    const confirmed = await p.confirm({
      message: `Remove environment '${resolvedName}'?`,
      initialValue: false,
    });

    if (p.isCancel(confirmed)) {
      p.cancel('Cancelled');
      process.exit(0);
    }

    if (!confirmed) {
      p.log.info('No changes made');
      return;
    }
  }

  await envStore.remove(resolvedName);

  if (isJsonMode()) {
    logJson({
      type: 'env:removed',
      data: { name: resolvedName },
      timestamp: now(),
    });
    return;
  }

  p.log.success(`Environment '${resolvedName}' removed`);
}
