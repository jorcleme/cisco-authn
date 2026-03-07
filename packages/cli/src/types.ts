// The four canonical auth flow patterns
export type AuthFlow =
  | 'auth-code-server'    // Web App + OpenID Connect (confidential client)
  | 'auth-code-pkce'      // SPA / Native App (public client + PKCE)
  | 'client-credentials'  // API / App-to-App (machine-to-machine)
  | 'saml';               // Web App + SAML SP

// Grant types available for the Native Application flow (non-workforce OIDC).
// authorization_code_pkce is always required; the others are optional add-ons.
export type GrantType =
  | 'authorization_code_pkce'  // required — always selected
  | 'device_authorization'     // optional — headless/CLI device flow
  | 'refresh_token';           // optional — long-lived sessions

export type Audience = 'workforce' | 'non-workforce';
export type Provider = 'duo' | 'okta' | 'non-workforce';
export type AppType = 'native' | 'spa' | 'web-app' | 'api';
export type Integration = 'openid' | 'saml';
export type ApiPattern = 'app-to-app' | 'mashery' | 'mulesoft';
export type Framework = 'sveltekit' | 'nextjs' | 'react-router' | 'tanstack' | 'react-spa' | 'vanilla';
export type DetectedFramework = Framework | null;
export type PackageManager = 'bun' | 'npm' | 'yarn' | 'pnpm';
export type OidcScope = 'openid' | 'profile' | 'email' | 'groups';

export const DEFAULT_OIDC_SCOPES: OidcScope[] = ['openid', 'profile', 'email'];

export const DEFAULT_OIDC_CLAIM_MAPPING = {
  firstNameClaim: 'given_name',
  fullNameClaim: 'name',
  lastNameClaim: 'family_name',
  userNameClaim: 'preferred_username',
  emailClaim: 'email',
  displayNameClaim: 'display_name',
  memberOfClaim: 'member_of',
  companyClaim: 'company',
  telephoneNumberClaim: 'phone_number',
  managerClaim: 'manager',
  titleClaim: 'title',
  groupsClaim: 'groups',
} as const;

export interface OidcClaimMapping {
  scopes: OidcScope[];
  firstNameClaim: string;
  fullNameClaim: string;
  lastNameClaim: string;
  userNameClaim: string;
  emailClaim: string;
  displayNameClaim?: string;
  memberOfClaim?: string;
  companyClaim?: string;
  telephoneNumberClaim?: string;
  managerClaim?: string;
  titleClaim?: string;
  groupsClaim: string;
  groupsFilter?: string;
}

// Duo discovery URLs are per-app and include the CLIENT_ID in the path.
// Apps are registered at https://myid-sso.cisco.com
export type DuoEnvironment = 'non-prod' | 'prod';

export const DUO_BASE_URLS: Record<DuoEnvironment, string> = {
  'non-prod': 'https://sso-345c0691.sso.duosecurity.com/oidc',
  'prod':     'https://sso-dbbfec7f.sso.duosecurity.com/oidc',
} as const;

export function buildDuoDiscoveryUrl(env: DuoEnvironment, clientId: string): string {
  return `${DUO_BASE_URLS[env]}/${clientId}/.well-known/openid-configuration`;
}

export interface ProjectInfo {
  framework: Framework;
  srcDir: string;
  packageManager: PackageManager;
}

export interface AuthCredentials {
  clientId?: string;
  clientSecret?: string;
  discoveryUrl?: string;
  tokenIntrospectionUrl?: string;
}

// Redirect URI configuration for native applications (non-workforce OIDC).
// loginRedirectUris is required (at least one); the rest are optional.
export interface RedirectUris {
  loginRedirectUris: string[];   // required — must match what is registered in myid-sso
  logoutRedirectUris?: string[]; // optional
  initiateLoginUri?: string;     // optional — Okta-initiated login endpoint
}

// ── SAML Web Application types ─────────────────────────────────────────────
// These map directly to the fields in the myid-sso.cisco.com portal SAML app
// registration flow. See: https://myid-sso.cisco.com

/**
 * SAML NameID format — controls how the IdP identifies the subject in the assertion.
 * Corresponds to the 'Name ID Format' field in the myid-sso portal.
 */
export type SamlNameIdFormat =
  | 'unspecified'      // IdP chooses the format (most permissive)
  | 'emailAddress'     // urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress
  | 'x509SubjectName'  // X.509 certificate subject name (rare for web apps)
  | 'persistent'       // Stable, opaque identifier — never reassigned across sessions
  | 'transient';       // Temporary per-session identifier — not stored

/**
 * Application Username — controls what value Okta/Duo sends as the NameID.
 * Corresponds to the 'Application Username' field in the myid-sso portal.
 */
export type SamlAppUsername =
  | 'username'         // Full Okta username (often an email)
  | 'usernamePrefix'   // Portion before '@' in the Okta username
  | 'email'            // User's email address
  | 'emailPrefix'      // Portion before '@' in the email
  | 'custom'           // Admin-defined expression (custom attribute mapping)
  | 'none';            // No username sent in assertion

/** A single SAML attribute statement — maps an IdP attribute name to a value/expression. */
export interface SamlAttributeStatement {
  /** Attribute name as it will appear in the SAML assertion (e.g. 'email', 'groups'). */
  name: string;
  /** Value or expression mapped to this attribute (e.g. 'user.email'). */
  value: string;
}

/**
 * SAML Service Provider configuration for the Web Application flow.
 * Only present on AuthConfig when authFlow === 'saml'.
 */
export interface SamlConfig {
  /** Audience URI / Entity ID — the SP's unique identifier registered with the IdP. */
  entityId: string;
  /**
   * Assertion Consumer Service URLs — one or more endpoints where the IdP POSTs
   * SAML assertions. The first entry is the default ACS URL.
   */
  acsUrls: string[];
  /** Default RelayState — opaque string returned with the SAML response. Optional. */
  defaultRelayState?: string;
  /**
   * Single Logout Service URL — the SP endpoint that handles IdP-initiated logout.
   * Only configurable without a signing certificate; optional.
   */
  sloUrl?: string;
  /** NameID format that controls how the subject is identified in the assertion. */
  nameIdFormat: SamlNameIdFormat;
  /** Username format that controls what value is sent as the NameID. */
  appUsername: SamlAppUsername;
  /**
   * Optional SAML attribute statements — static claim mappings from IdP profile fields.
   * Developer responsibility; captured in config file, not .env.
   */
  attributeStatements?: SamlAttributeStatement[];
}

export interface AuthConfig {
  audience: Audience;
  provider: Provider;
  appType: AppType;
  integration?: Integration;
  apiPattern?: ApiPattern;
  authFlow: AuthFlow;
  framework: Framework;
  duoEnvironment?: DuoEnvironment;
  credentials?: AuthCredentials;
  /** Only present for native app (non-workforce OIDC). PKCE is always included. */
  grantTypes?: GrantType[];
  /** Only present for native app (non-workforce OIDC). */
  redirectUris?: RedirectUris;
  oidcClaimMapping?: OidcClaimMapping;
  /** Only present for SAML Web Application flow (integration === 'saml'). */
  samlConfig?: SamlConfig;
}

// Auth/token URLs are NOT stored here — they are fetched at runtime from the
// OIDC discovery document (CISCO_DISCOVERY_URL). This is the correct OIDC pattern
// and the only workable approach for Duo (endpoints include the CLIENT_ID).
export const CISCO_ENDPOINTS = {
  okta: {
    discoveryUrl: 'https://id.cisco.com/oauth2/default/.well-known/openid-configuration',
  },
  'non-workforce': {
    discoveryUrl: 'https://id.cisco.com/oauth2/default/.well-known/openid-configuration',
  },
} as const;

export interface TemplateVars {
  PROJECT_NAME: string;
  CISCO_CLIENT_ID: string;
  CISCO_CLIENT_SECRET: string;
  CISCO_DISCOVERY_URL: string;
  /** Primary login redirect path/URI (first entry in loginRedirectUris, or default '/auth/callback'). */
  CISCO_CALLBACK_PATH: string;
  CISCO_LOGOUT_PATH: string;
  CISCO_OIDC_SCOPE?: string;
  CISCO_OIDC_CLAIM_FIRST_NAME?: string;
  CISCO_OIDC_CLAIM_FULL_NAME?: string;
  CISCO_OIDC_CLAIM_LAST_NAME?: string;
  CISCO_OIDC_CLAIM_USER_NAME?: string;
  CISCO_OIDC_CLAIM_EMAIL?: string;
  CISCO_OIDC_CLAIM_DISPLAY_NAME?: string;
  CISCO_OIDC_CLAIM_MEMBER_OF?: string;
  CISCO_OIDC_CLAIM_COMPANY?: string;
  CISCO_OIDC_CLAIM_TELEPHONE_NUMBER?: string;
  CISCO_OIDC_CLAIM_MANAGER?: string;
  CISCO_OIDC_CLAIM_TITLE?: string;
  CISCO_OIDC_CLAIM_GROUPS?: string;
  CISCO_OIDC_GROUPS_FILTER?: string;
  /**
   * All login redirect URIs as a comma-separated string.
   * Matches what is registered in myid-sso for native apps.
   * For non-native apps this mirrors CISCO_CALLBACK_PATH.
   */
  CISCO_REDIRECT_URIS: string;
  /** Comma-separated logout redirect URIs. Empty string when not configured. */
  CISCO_LOGOUT_REDIRECT_URIS: string;
  /** Initiate Login URI for Okta-initiated SSO. Empty string when not configured. */
  CISCO_INITIATE_LOGIN_URI: string;
  AUDIENCE_LABEL: string;
  PROVIDER_LABEL: string;
  FLOW_LABEL: string;
  FRAMEWORK_LABEL: string;
  // ── SAML Web Application fields ────────────────────────────────────────
  /** Audience URI / Entity ID. Empty string for non-SAML flows. */
  CISCO_SAML_ENTITY_ID: string;
  /** Primary (default) ACS URL — first entry in acsUrls. Empty string for non-SAML flows. */
  CISCO_SAML_ACS_URL: string;
  /** All ACS URLs comma-separated. Empty string for non-SAML flows. */
  CISCO_SAML_ACS_URLS: string;
  /** Default RelayState. Empty string if not configured or non-SAML. */
  CISCO_SAML_RELAY_STATE: string;
  /** Single Logout Service URL. Empty string if not configured or non-SAML. */
  CISCO_SAML_SLO_URL: string;
  /** NameID format string. Empty string for non-SAML flows. */
  CISCO_SAML_NAME_ID_FORMAT: string;
  /** Application Username type. Empty string for non-SAML flows. */
  CISCO_SAML_APP_USERNAME: string;
}

export interface ScaffoldOptions {
  config: AuthConfig;
  projectInfo: ProjectInfo;
  overwrite: boolean;
}

export function deriveAuthFlow(config: Omit<AuthConfig, 'authFlow'>): AuthFlow {
  const { appType, integration } = config;
  if (appType === 'api') return 'client-credentials';
  if (appType === 'spa' || appType === 'native') return 'auth-code-pkce';
  if (appType === 'web-app') {
    if (integration === 'saml') return 'saml';
    return 'auth-code-server';
  }
  return 'auth-code-server';
}

export type IntegrationKey =
  | 'authjs'
  | 'oidc-client-ts'
  | 'node-saml'
  | 'client-credentials-raw';

export function deriveIntegrationKey(config: Pick<AuthConfig, 'appType' | 'integration' | 'framework'>): IntegrationKey {
  const { appType, integration } = config;
  if (appType === 'api') return 'client-credentials-raw';
  if (appType === 'spa' || appType === 'native') return 'oidc-client-ts';
  if (appType === 'web-app') {
    if (integration === 'saml') return 'node-saml';
    return 'authjs';
  }
  return 'authjs';
}
