import * as p from '@clack/prompts';
import { envStore } from '../../lib/env-store.js';
import { isJsonMode, logJson } from '../../utils/output.js';

function now() {
  return new Date().toISOString();
}

function maskClientId(clientId: string): string {
  if (clientId.length <= 6) return `${clientId.slice(0, 2)}***`;
  return `${clientId.slice(0, 3)}***${clientId.slice(-2)}`;
}

export async function runEnvListCommand(): Promise<void> {
  const [list, active] = await Promise.all([envStore.list(), envStore.getActive()]);

  if (isJsonMode()) {
    logJson({
      type: 'env:list',
      data: {
        active,
        envs: list.map((env) => ({
          name: env.name,
          clientId: env.credentials.clientId,
          createdAt: env.createdAt,
          updatedAt: env.updatedAt,
          active: env.name === active,
        })),
      },
      timestamp: now(),
    });
    return;
  }

  if (list.length === 0) {
    p.log.warn('No environments configured');
    return;
  }

  p.log.message('Configured environments:');
  for (const env of list) {
    const marker = env.name === active ? '*' : ' ';
    const clientId = maskClientId(env.credentials.clientId);
    p.log.message(`${marker} ${env.name}  clientId=${clientId}  created=${env.createdAt}`);
  }
}
