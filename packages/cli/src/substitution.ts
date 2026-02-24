import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import type { AuthConfig, TemplateVars } from './types.js';
import { CISCO_ENDPOINTS, DUO_BASE_URLS, buildDuoDiscoveryUrl } from './types.js';

export function substituteVars(template: string, vars: TemplateVars): string {
  const tokens = [...template.matchAll(/\{\{([A-Z_]+)\}\}/g)].map(m => m[1]);
  const missing = tokens.filter(token => !(token in vars) || vars[token as keyof TemplateVars] === undefined);
  if (missing.length > 0) {
    throw new Error(`Missing substitution variables: ${missing.join(', ')}`);
  }
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => vars[key as keyof TemplateVars]);
}

export function processTemplateFile(filePath: string, vars: TemplateVars): string {
  const content = readFileSync(filePath, 'utf8');
  return substituteVars(content, vars);
}

function resolveDuoDiscoveryUrl(config: AuthConfig): string {
  if (config.credentials?.discoveryUrl) return config.credentials.discoveryUrl;
  const clientId = config.credentials?.clientId;
  const env = config.duoEnvironment;
  if (env && clientId) return buildDuoDiscoveryUrl(env, clientId);
  if (env) return `${DUO_BASE_URLS[env]}/your-client-id/.well-known/openid-configuration`;
  return 'https://sso-{ENV_ID}.sso.duosecurity.com/oidc/your-client-id/.well-known/openid-configuration';
}

export function buildTemplateVars(config: AuthConfig, cwd: string): TemplateVars {
  let discoveryUrl: string;
  if (config.provider === 'duo') {
    discoveryUrl = resolveDuoDiscoveryUrl(config);
  } else {
    const endpoints = CISCO_ENDPOINTS[config.provider as keyof typeof CISCO_ENDPOINTS];
    discoveryUrl = config.credentials?.discoveryUrl ?? endpoints.discoveryUrl;
  }

  // Resolve primary callback path and the full redirect URIs list.
  // For native apps, loginRedirectUris is user-supplied (required by myid-sso).
  // For every other app type, we default to '/auth/callback'.
  const loginRedirectUris: string[] =
    config.redirectUris?.loginRedirectUris ?? ['/auth/callback'];
  const primaryCallbackPath = loginRedirectUris[0];

  const logoutRedirectUris: string[] = config.redirectUris?.logoutRedirectUris ?? [];
  const initiateLoginUri: string = config.redirectUris?.initiateLoginUri ?? '';
  const saml = config.samlConfig;
  return {
    PROJECT_NAME: basename(cwd),
    CISCO_CLIENT_ID: config.credentials?.clientId ?? 'your-client-id',
    CISCO_CLIENT_SECRET: config.credentials?.clientSecret ?? 'your-client-secret',
    CISCO_DISCOVERY_URL: discoveryUrl,
    CISCO_CALLBACK_PATH: primaryCallbackPath,
    CISCO_LOGOUT_PATH: '/auth/logout',
    CISCO_REDIRECT_URIS: loginRedirectUris.join(','),
    CISCO_LOGOUT_REDIRECT_URIS: logoutRedirectUris.join(','),
    CISCO_INITIATE_LOGIN_URI: initiateLoginUri,
    AUDIENCE_LABEL: config.audience === 'workforce' ? 'Workforce' : 'Non-Workforce',
    PROVIDER_LABEL:
      config.provider === 'duo'
        ? 'Workforce DUO'
        : config.provider === 'okta'
          ? 'Workforce Okta'
          : 'Non-Workforce',
    FLOW_LABEL: config.authFlow,
    FRAMEWORK_LABEL: config.framework,
    // SAML fields — populated only when authFlow === 'saml'; empty string otherwise.
    CISCO_SAML_ENTITY_ID: saml?.entityId ?? '',
    CISCO_SAML_ACS_URL: saml?.acsUrls[0] ?? '',
    CISCO_SAML_ACS_URLS: saml?.acsUrls.join(',') ?? '',
    CISCO_SAML_RELAY_STATE: saml?.defaultRelayState ?? '',
    CISCO_SAML_SLO_URL: saml?.sloUrl ?? '',
    CISCO_SAML_NAME_ID_FORMAT: saml?.nameIdFormat ?? '',
    CISCO_SAML_APP_USERNAME: saml?.appUsername ?? '',
  };
}
