import * as p from '@clack/prompts';
import { envStore } from '../../lib/env-store.js';
import { isJsonMode, logJson } from '../../utils/output.js';

function now() {
  return new Date().toISOString();
}

export async function runEnvSwitchCommand(name: string): Promise<void> {
  const resolvedName = String(name).trim();
  if (!resolvedName) {
    throw new Error('Environment name is required');
  }

  const env = await envStore.get(resolvedName);
  if (!env) {
    throw new Error(`Environment '${resolvedName}' not found`);
  }

  await envStore.setActive(resolvedName);

  if (isJsonMode()) {
    logJson({
      type: 'env:switched',
      data: { name: resolvedName },
      timestamp: now(),
    });
    return;
  }

  p.log.success(`Active environment set to '${resolvedName}'`);
}
