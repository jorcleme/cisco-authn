export interface OIDCProviderOptions {
  clientId: string;
  clientSecret?: string;
  discoveryUrl: string;
  redirectUri: string;
  scopes?: string[];
  tokenIntrospectionUrl?: string;
}

export interface OIDCConfig {
  clientId: string;
  clientSecret?: string;
  issuer: string;
  redirectUri: string;
  scopes: string[];
  tokenIntrospectionUrl?: string;
}

export function createOIDCConfig(options: OIDCProviderOptions): OIDCConfig {
  const { clientId, clientSecret, discoveryUrl, redirectUri, scopes, tokenIntrospectionUrl } = options;

  const issuer = discoveryUrl.replace(/\/.well-known\/openid-configuration$/, '');

  return {
    clientId,
    clientSecret,
    issuer,
    redirectUri,
    scopes: scopes ?? ['openid', 'email', 'profile'],
    tokenIntrospectionUrl,
  };
}
