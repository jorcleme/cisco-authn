import * as p from '@clack/prompts';
import { envStore } from '../../lib/env-store.js';
import { isJsonMode, logJson } from '../../utils/output.js';

function now() {
  return new Date().toISOString();
}

export async function runEnvAddCommand(nameArg?: string): Promise<void> {
  const nameInput = nameArg ?? await p.text({
    message: 'Environment name?',
    placeholder: 'staging',
    validate: (value) => (String(value).trim().length === 0 ? 'Environment name is required' : undefined),
  });

  if (p.isCancel(nameInput)) {
    p.cancel('Cancelled');
    process.exit(0);
  }

  const name = String(nameInput).trim();

  const clientIdInput = await p.text({
    message: 'CLIENT_ID',
    validate: (value) => (String(value).trim().length === 0 ? 'CLIENT_ID is required' : undefined),
  });

  if (p.isCancel(clientIdInput)) {
    p.cancel('Cancelled');
    process.exit(0);
  }

  const clientSecretInput = await p.password({
    message: 'CLIENT_SECRET',
    validate: (value) => (String(value).trim().length === 0 ? 'CLIENT_SECRET is required' : undefined),
  });

  if (p.isCancel(clientSecretInput)) {
    p.cancel('Cancelled');
    process.exit(0);
  }

  const discoveryUrlInput = await p.text({
    message: 'Discovery URL (optional)',
    placeholder: 'https://id.cisco.com/oauth2/default/.well-known/openid-configuration',
  });

  if (p.isCancel(discoveryUrlInput)) {
    p.cancel('Cancelled');
    process.exit(0);
  }

  const tokenIntrospectionUrlInput = await p.text({
    message: 'Token Introspection URL (optional)',
    placeholder: 'https://id.cisco.com/oauth2/default/v1/introspect',
  });

  if (p.isCancel(tokenIntrospectionUrlInput)) {
    p.cancel('Cancelled');
    process.exit(0);
  }

  await envStore.add(name, {
    clientId: String(clientIdInput),
    clientSecret: String(clientSecretInput),
    discoveryUrl: String(discoveryUrlInput).trim() || undefined,
    tokenIntrospectionUrl: String(tokenIntrospectionUrlInput).trim() || undefined,
  });

  if (isJsonMode()) {
    logJson({
      type: 'env:added',
      data: { name },
      timestamp: now(),
    });
    return;
  }

  p.log.success(`Environment '${name}' saved`);

  const setActive = await p.confirm({
    message: 'Set as active environment?',
    initialValue: true,
  });

  if (p.isCancel(setActive)) {
    p.cancel('Cancelled');
    process.exit(0);
  }

  if (setActive) {
    await envStore.setActive(name);
    p.log.success(`Active environment set to '${name}'`);
  }
}
