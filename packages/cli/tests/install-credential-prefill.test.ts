import { test, expect, describe } from 'bun:test';
import { mergeCredentials } from '../src/commands/install.js';
import type { AuthConfig, AuthCredentials } from '../src/types.js';

const baseConfig: AuthConfig = {
  audience: 'workforce',
  provider: 'okta',
  appType: 'web-app',
  authFlow: 'auth-code-server',
  framework: 'sveltekit',
};

const fullCreds: AuthCredentials = {
  clientId: 'env-client-id',
  clientSecret: 'env-client-secret',
  discoveryUrl: 'https://id.cisco.com/oauth2/default/.well-known/openid-configuration',
  tokenIntrospectionUrl: 'https://id.cisco.com/oauth2/default/v1/introspect',
};

const partialCreds: AuthCredentials = {
  clientId: 'env-client-id',
  clientSecret: 'env-client-secret',
};

describe('mergeCredentials', () => {
  describe('when activeEnvCreds is null', () => {
    test('returns config unchanged', () => {
      const config: AuthConfig = { ...baseConfig, credentials: { clientId: 'user-id' } };
      const result = mergeCredentials(config, null);
      expect(result).toStrictEqual(config);
    });

    test('returns config unchanged when config has no credentials', () => {
      const result = mergeCredentials(baseConfig, null);
      expect(result).toStrictEqual(baseConfig);
    });
  });

  describe('when config has no credentials (full env prefill)', () => {
    test('fills all fields from the active env', () => {
      const result = mergeCredentials(baseConfig, fullCreds);
      expect(result.credentials?.clientId).toBe('env-client-id');
      expect(result.credentials?.clientSecret).toBe('env-client-secret');
      expect(result.credentials?.discoveryUrl).toBe(fullCreds.discoveryUrl);
      expect(result.credentials?.tokenIntrospectionUrl).toBe(fullCreds.tokenIntrospectionUrl);
    });

    test('fills only required fields when env creds are partial', () => {
      const result = mergeCredentials(baseConfig, partialCreds);
      expect(result.credentials?.clientId).toBe('env-client-id');
      expect(result.credentials?.clientSecret).toBe('env-client-secret');
      expect(result.credentials?.discoveryUrl).toBeUndefined();
      expect(result.credentials?.tokenIntrospectionUrl).toBeUndefined();
    });
  });

  describe('when config already has credentials (user values win)', () => {
    test('user-provided clientId overrides env clientId', () => {
      const config: AuthConfig = { ...baseConfig, credentials: { clientId: 'user-id' } };
      const result = mergeCredentials(config, fullCreds);
      expect(result.credentials?.clientId).toBe('user-id');
    });

    test('user-provided clientSecret overrides env clientSecret', () => {
      const config: AuthConfig = { ...baseConfig, credentials: { clientSecret: 'user-secret' } };
      const result = mergeCredentials(config, fullCreds);
      expect(result.credentials?.clientSecret).toBe('user-secret');
    });

    test('user-provided discoveryUrl overrides env discoveryUrl', () => {
      const config: AuthConfig = {
        ...baseConfig,
        credentials: { discoveryUrl: 'https://custom.example.com/.well-known/openid-configuration' },
      };
      const result = mergeCredentials(config, fullCreds);
      expect(result.credentials?.discoveryUrl).toBe('https://custom.example.com/.well-known/openid-configuration');
    });

    test('user-provided tokenIntrospectionUrl overrides env value', () => {
      const config: AuthConfig = {
        ...baseConfig,
        credentials: { tokenIntrospectionUrl: 'https://custom.example.com/introspect' },
      };
      const result = mergeCredentials(config, fullCreds);
      expect(result.credentials?.tokenIntrospectionUrl).toBe('https://custom.example.com/introspect');
    });

    test('user fields not set fall back to env values', () => {
      const config: AuthConfig = {
        ...baseConfig,
        credentials: { clientId: 'user-id', clientSecret: 'user-secret' },
      };
      const result = mergeCredentials(config, fullCreds);
      expect(result.credentials?.clientId).toBe('user-id');
      expect(result.credentials?.clientSecret).toBe('user-secret');
      expect(result.credentials?.discoveryUrl).toBe(fullCreds.discoveryUrl);
      expect(result.credentials?.tokenIntrospectionUrl).toBe(fullCreds.tokenIntrospectionUrl);
    });

    test('fully-specified user creds are never overridden by env', () => {
      const config: AuthConfig = {
        ...baseConfig,
        credentials: {
          clientId: 'user-id',
          clientSecret: 'user-secret',
          discoveryUrl: 'https://user.example.com/.well-known/openid-configuration',
          tokenIntrospectionUrl: 'https://user.example.com/introspect',
        },
      };
      const result = mergeCredentials(config, fullCreds);
      expect(result.credentials?.clientId).toBe('user-id');
      expect(result.credentials?.clientSecret).toBe('user-secret');
      expect(result.credentials?.discoveryUrl).toBe('https://user.example.com/.well-known/openid-configuration');
      expect(result.credentials?.tokenIntrospectionUrl).toBe('https://user.example.com/introspect');
    });
  });

  describe('credentials omitted when all values are empty', () => {
    test('sets credentials to undefined when merged result has no non-empty strings', () => {
      const config: AuthConfig = { ...baseConfig, credentials: {} };
      const emptyCreds: AuthCredentials = {};
      const result = mergeCredentials(config, emptyCreds);
      expect(result.credentials).toBeUndefined();
    });
  });

  describe('non-credential config fields are preserved', () => {
    test('authFlow, framework, audience, provider, appType are unchanged after merge', () => {
      const result = mergeCredentials(baseConfig, fullCreds);
      expect(result.authFlow).toBe('auth-code-server');
      expect(result.framework).toBe('sveltekit');
      expect(result.audience).toBe('workforce');
      expect(result.provider).toBe('okta');
      expect(result.appType).toBe('web-app');
    });

    test('optional fields on config are preserved (grantTypes, redirectUris)', () => {
      const config: AuthConfig = {
        ...baseConfig,
        appType: 'native',
        authFlow: 'auth-code-pkce',
        grantTypes: ['authorization_code_pkce', 'refresh_token'],
        redirectUris: {
          loginRedirectUris: ['myapp://callback'],
          logoutRedirectUris: ['myapp://logout'],
        },
      };
      const result = mergeCredentials(config, partialCreds);
      expect(result.grantTypes).toStrictEqual(['authorization_code_pkce', 'refresh_token']);
      expect(result.redirectUris?.loginRedirectUris).toStrictEqual(['myapp://callback']);
    });
  });
});
