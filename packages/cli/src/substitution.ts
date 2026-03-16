import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import type { AuthConfig, TemplateVars } from './types.js';
import {
  CISCO_ENDPOINTS,
  DUO_BASE_URLS,
  buildDuoDiscoveryUrl,
  DEFAULT_OIDC_CLAIM_MAPPING,
  DEFAULT_OIDC_SCOPES,
} from './types.js';

export function substituteVars(template: string, vars: TemplateVars): string {
  const tokens = [...template.matchAll(/\{\{([A-Z_]+)\}\}/g)].map(m => m[1]);
  const missing = tokens.filter(token => !(token in vars) || vars[token as keyof TemplateVars] === undefined);
  if (missing.length > 0) {
    throw new Error(`Missing substitution variables: ${missing.join(', ')}`);
  }
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => vars[key as keyof TemplateVars]!);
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
  const loginRedirectUris: string[] =
    config.redirectUris?.loginRedirectUris ?? ['/auth/callback'];
  const primaryCallbackPath = loginRedirectUris[0];

  const logoutRedirectUris: string[] = config.redirectUris?.logoutRedirectUris ?? [];
  const initiateLoginUri: string = config.redirectUris?.initiateLoginUri ?? '';
  const saml = config.samlConfig;
  const oidcClaimMapping = config.oidcClaimMapping;
  const oidcScope = oidcClaimMapping?.scopes?.join(' ') ?? DEFAULT_OIDC_SCOPES.join(' ');
  return {
    PROJECT_NAME: basename(cwd),
    CISCO_CLIENT_ID: config.credentials?.clientId ?? 'your-client-id',
    CISCO_CLIENT_SECRET: config.credentials?.clientSecret ?? 'your-client-secret',
    CISCO_DISCOVERY_URL: discoveryUrl,
    CISCO_CALLBACK_PATH: primaryCallbackPath,
    CISCO_LOGOUT_PATH: '/auth/logout',
    CISCO_OIDC_SCOPE: oidcScope,
    CISCO_OIDC_CLAIM_FIRST_NAME: oidcClaimMapping?.firstNameClaim ?? DEFAULT_OIDC_CLAIM_MAPPING.firstNameClaim,
    CISCO_OIDC_CLAIM_FULL_NAME: oidcClaimMapping?.fullNameClaim ?? DEFAULT_OIDC_CLAIM_MAPPING.fullNameClaim,
    CISCO_OIDC_CLAIM_LAST_NAME: oidcClaimMapping?.lastNameClaim ?? DEFAULT_OIDC_CLAIM_MAPPING.lastNameClaim,
    CISCO_OIDC_CLAIM_USER_NAME: oidcClaimMapping?.userNameClaim ?? DEFAULT_OIDC_CLAIM_MAPPING.userNameClaim,
    CISCO_OIDC_CLAIM_EMAIL: oidcClaimMapping?.emailClaim ?? DEFAULT_OIDC_CLAIM_MAPPING.emailClaim,
    CISCO_OIDC_CLAIM_DISPLAY_NAME: oidcClaimMapping?.displayNameClaim ?? DEFAULT_OIDC_CLAIM_MAPPING.displayNameClaim,
    CISCO_OIDC_CLAIM_MEMBER_OF: oidcClaimMapping?.memberOfClaim ?? DEFAULT_OIDC_CLAIM_MAPPING.memberOfClaim,
    CISCO_OIDC_CLAIM_COMPANY: oidcClaimMapping?.companyClaim ?? DEFAULT_OIDC_CLAIM_MAPPING.companyClaim,
    CISCO_OIDC_CLAIM_TELEPHONE_NUMBER: oidcClaimMapping?.telephoneNumberClaim ?? DEFAULT_OIDC_CLAIM_MAPPING.telephoneNumberClaim,
    CISCO_OIDC_CLAIM_MANAGER: oidcClaimMapping?.managerClaim ?? DEFAULT_OIDC_CLAIM_MAPPING.managerClaim,
    CISCO_OIDC_CLAIM_TITLE: oidcClaimMapping?.titleClaim ?? DEFAULT_OIDC_CLAIM_MAPPING.titleClaim,
    CISCO_OIDC_CLAIM_GROUPS: oidcClaimMapping?.groupsClaim ?? DEFAULT_OIDC_CLAIM_MAPPING.groupsClaim,
    CISCO_OIDC_GROUPS_FILTER: oidcClaimMapping?.groupsFilter ?? '',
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
