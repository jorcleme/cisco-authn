import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import { writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AuthConfig, TemplateVars } from '../src/types.js';
import { substituteVars, buildTemplateVars, processTemplateFile } from '../src/substitution.js';

const TEST_DIR = resolve(import.meta.dir, '.test-tmp');

describe('substitution.ts', () => {
  beforeEach(() => {
    if (!existsSync(TEST_DIR)) {
      mkdirSync(TEST_DIR, { recursive: true });
    }
  });

  afterEach(() => {
    if (existsSync(TEST_DIR)) {
      rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  describe('substituteVars', () => {
    describe('happy path - single variable', () => {
      test('substitutes a single variable in template', () => {
        const template = 'Hello {{PROJECT_NAME}}!';
        const vars: TemplateVars = {
          PROJECT_NAME: 'my-app',
          CISCO_CLIENT_ID: 'client-123',
          CISCO_CLIENT_SECRET: 'secret-456',
          CISCO_DISCOVERY_URL: 'https://discovery.example.com',
          CISCO_CALLBACK_PATH: '/auth/callback',
          CISCO_LOGOUT_PATH: '/auth/logout',
          CISCO_REDIRECT_URIS: '/auth/callback',
          CISCO_LOGOUT_REDIRECT_URIS: '',
          CISCO_INITIATE_LOGIN_URI: '',
          AUDIENCE_LABEL: 'Workforce',
          PROVIDER_LABEL: 'DUO',
          FLOW_LABEL: 'auth-code-server',
          FRAMEWORK_LABEL: 'sveltekit',
          CISCO_SAML_ENTITY_ID: '',
          CISCO_SAML_ACS_URL: '',
          CISCO_SAML_ACS_URLS: '',
          CISCO_SAML_RELAY_STATE: '',
          CISCO_SAML_SLO_URL: '',
          CISCO_SAML_NAME_ID_FORMAT: '',
          CISCO_SAML_APP_USERNAME: '',
        };

        const result = substituteVars(template, vars);
        expect(result).toBe('Hello my-app!');
      });
    });

    describe('happy path - multiple variables', () => {
      test('substitutes multiple different variables', () => {
        const template =
          'Project: {{PROJECT_NAME}}\nClient: {{CISCO_CLIENT_ID}}\nFramework: {{FRAMEWORK_LABEL}}';
        const vars: TemplateVars = {
          PROJECT_NAME: 'awesome-app',
          CISCO_CLIENT_ID: 'abc123',
          CISCO_CLIENT_SECRET: 'xyz789',
          CISCO_DISCOVERY_URL: 'https://discovery.example.com',
          CISCO_CALLBACK_PATH: '/auth/callback',
          CISCO_LOGOUT_PATH: '/auth/logout',
          CISCO_REDIRECT_URIS: '/auth/callback',
          CISCO_LOGOUT_REDIRECT_URIS: '',
          CISCO_INITIATE_LOGIN_URI: '',
          AUDIENCE_LABEL: 'Non-Workforce',
          PROVIDER_LABEL: 'Okta',
          FLOW_LABEL: 'auth-code-pkce',
          FRAMEWORK_LABEL: 'nextjs',
          CISCO_SAML_ENTITY_ID: '',
          CISCO_SAML_ACS_URL: '',
          CISCO_SAML_ACS_URLS: '',
          CISCO_SAML_RELAY_STATE: '',
          CISCO_SAML_SLO_URL: '',
          CISCO_SAML_NAME_ID_FORMAT: '',
          CISCO_SAML_APP_USERNAME: '',
        };

        const result = substituteVars(template, vars);
        expect(result).toBe('Project: awesome-app\nClient: abc123\nFramework: nextjs');
      });

      test('substitutes all 10 TemplateVars keys', () => {
        const template =
          '{{PROJECT_NAME}}-{{CISCO_CLIENT_ID}}-{{CISCO_CLIENT_SECRET}}-{{CISCO_DISCOVERY_URL}}-{{CISCO_CALLBACK_PATH}}-{{CISCO_LOGOUT_PATH}}-{{AUDIENCE_LABEL}}-{{PROVIDER_LABEL}}-{{FLOW_LABEL}}-{{FRAMEWORK_LABEL}}';
        const vars: TemplateVars = {
          PROJECT_NAME: 'p1',
          CISCO_CLIENT_ID: 'c1',
          CISCO_CLIENT_SECRET: 'cs',
          CISCO_DISCOVERY_URL: 'd1',
          CISCO_CALLBACK_PATH: 'cb',
          CISCO_LOGOUT_PATH: 'lo',
          CISCO_REDIRECT_URIS: 'cb',
          CISCO_LOGOUT_REDIRECT_URIS: '',
          CISCO_INITIATE_LOGIN_URI: '',
          AUDIENCE_LABEL: 'au',
          PROVIDER_LABEL: 'pr',
          FLOW_LABEL: 'fl',
          FRAMEWORK_LABEL: 'fr',
          CISCO_SAML_ENTITY_ID: '',
          CISCO_SAML_ACS_URL: '',
          CISCO_SAML_ACS_URLS: '',
          CISCO_SAML_RELAY_STATE: '',
          CISCO_SAML_SLO_URL: '',
          CISCO_SAML_NAME_ID_FORMAT: '',
          CISCO_SAML_APP_USERNAME: '',
        };

        const result = substituteVars(template, vars);
        expect(result).toBe('p1-c1-cs-d1-cb-lo-au-pr-fl-fr');
      });

      test('handles repeated variables', () => {
        const template = '{{PROJECT_NAME}} is {{PROJECT_NAME}} repeated twice';
        const vars: TemplateVars = {
          PROJECT_NAME: 'repeat-me',
          CISCO_CLIENT_ID: 'c1',
          CISCO_CLIENT_SECRET: 'cs',
          CISCO_DISCOVERY_URL: 'd1',
          CISCO_CALLBACK_PATH: 'cb',
          CISCO_LOGOUT_PATH: 'lo',
          CISCO_REDIRECT_URIS: 'cb',
          CISCO_LOGOUT_REDIRECT_URIS: '',
          CISCO_INITIATE_LOGIN_URI: '',
          AUDIENCE_LABEL: 'au',
          PROVIDER_LABEL: 'pr',
          FLOW_LABEL: 'fl',
          FRAMEWORK_LABEL: 'fr',
          CISCO_SAML_ENTITY_ID: '',
          CISCO_SAML_ACS_URL: '',
          CISCO_SAML_ACS_URLS: '',
          CISCO_SAML_RELAY_STATE: '',
          CISCO_SAML_SLO_URL: '',
          CISCO_SAML_NAME_ID_FORMAT: '',
          CISCO_SAML_APP_USERNAME: '',
        };

        const result = substituteVars(template, vars);
        expect(result).toBe('repeat-me is repeat-me repeated twice');
      });
    });

    describe('error case - missing variables', () => {
      test('throws error when a required variable is missing', () => {
        const template = 'Hello {{MISSING_VAR}}!';
        const vars: TemplateVars = {
          PROJECT_NAME: 'my-app',
          CISCO_CLIENT_ID: 'c1',
          CISCO_CLIENT_SECRET: 'cs',
          CISCO_DISCOVERY_URL: 'd1',
          CISCO_CALLBACK_PATH: 'cb',
          CISCO_LOGOUT_PATH: 'lo',
          CISCO_REDIRECT_URIS: 'cb',
          CISCO_LOGOUT_REDIRECT_URIS: '',
          CISCO_INITIATE_LOGIN_URI: '',
          AUDIENCE_LABEL: 'au',
          PROVIDER_LABEL: 'pr',
          FLOW_LABEL: 'fl',
          FRAMEWORK_LABEL: 'fr',
          CISCO_SAML_ENTITY_ID: '',
          CISCO_SAML_ACS_URL: '',
          CISCO_SAML_ACS_URLS: '',
          CISCO_SAML_RELAY_STATE: '',
          CISCO_SAML_SLO_URL: '',
          CISCO_SAML_NAME_ID_FORMAT: '',
          CISCO_SAML_APP_USERNAME: '',
        };

        expect(() => substituteVars(template, vars)).toThrow('Missing substitution variables: MISSING_VAR');
      });

      test('throws error with list of all missing variables', () => {
        const template = 'Project: {{PROJECT_NAME}}, Config: {{CONFIG_KEY}}, Other: {{OTHER_KEY}}';
        const vars: TemplateVars = {
          PROJECT_NAME: 'my-app',
          CISCO_CLIENT_ID: 'c1',
          CISCO_CLIENT_SECRET: 'cs',
          CISCO_DISCOVERY_URL: 'd1',
          CISCO_CALLBACK_PATH: 'cb',
          CISCO_LOGOUT_PATH: 'lo',
          CISCO_REDIRECT_URIS: 'cb',
          CISCO_LOGOUT_REDIRECT_URIS: '',
          CISCO_INITIATE_LOGIN_URI: '',
          AUDIENCE_LABEL: 'au',
          PROVIDER_LABEL: 'pr',
          FLOW_LABEL: 'fl',
          FRAMEWORK_LABEL: 'fr',
          CISCO_SAML_ENTITY_ID: '',
          CISCO_SAML_ACS_URL: '',
          CISCO_SAML_ACS_URLS: '',
          CISCO_SAML_RELAY_STATE: '',
          CISCO_SAML_SLO_URL: '',
          CISCO_SAML_NAME_ID_FORMAT: '',
          CISCO_SAML_APP_USERNAME: '',
        };

        try {
          substituteVars(template, vars);
          expect.unreachable();
        } catch (e) {
          const errorMsg = (e as Error).message;
          expect(errorMsg).toContain('CONFIG_KEY');
          expect(errorMsg).toContain('OTHER_KEY');
        }
      });

      test('throws error when variable is undefined (explicitly)', () => {
        const template = 'Value: {{PROJECT_NAME}}';
        const vars: TemplateVars = {
          PROJECT_NAME: undefined as unknown as string,
          CISCO_CLIENT_ID: 'c1',
          CISCO_CLIENT_SECRET: 'cs',
          CISCO_DISCOVERY_URL: 'd1',
          CISCO_CALLBACK_PATH: 'cb',
          CISCO_LOGOUT_PATH: 'lo',
          CISCO_REDIRECT_URIS: 'cb',
          CISCO_LOGOUT_REDIRECT_URIS: '',
          CISCO_INITIATE_LOGIN_URI: '',
          AUDIENCE_LABEL: 'au',
          PROVIDER_LABEL: 'pr',
          FLOW_LABEL: 'fl',
          FRAMEWORK_LABEL: 'fr',
          CISCO_SAML_ENTITY_ID: '',
          CISCO_SAML_ACS_URL: '',
          CISCO_SAML_ACS_URLS: '',
          CISCO_SAML_RELAY_STATE: '',
          CISCO_SAML_SLO_URL: '',
          CISCO_SAML_NAME_ID_FORMAT: '',
          CISCO_SAML_APP_USERNAME: '',
        };

        expect(() => substituteVars(template, vars)).toThrow('Missing substitution variables: PROJECT_NAME');
      });

      test('throws error for completely empty template with vars needing substitution', () => {
        const template = 'No variables here';
        const vars: TemplateVars = {
          PROJECT_NAME: 'my-app',
          CISCO_CLIENT_ID: 'c1',
          CISCO_CLIENT_SECRET: 'cs',
          CISCO_DISCOVERY_URL: 'd1',
          CISCO_CALLBACK_PATH: 'cb',
          CISCO_LOGOUT_PATH: 'lo',
          CISCO_REDIRECT_URIS: 'cb',
          CISCO_LOGOUT_REDIRECT_URIS: '',
          CISCO_INITIATE_LOGIN_URI: '',
          AUDIENCE_LABEL: 'au',
          PROVIDER_LABEL: 'pr',
          FLOW_LABEL: 'fl',
          FRAMEWORK_LABEL: 'fr',
          CISCO_SAML_ENTITY_ID: '',
          CISCO_SAML_ACS_URL: '',
          CISCO_SAML_ACS_URLS: '',
          CISCO_SAML_RELAY_STATE: '',
          CISCO_SAML_SLO_URL: '',
          CISCO_SAML_NAME_ID_FORMAT: '',
          CISCO_SAML_APP_USERNAME: '',
        };
        const result = substituteVars(template, vars);
        expect(result).toBe('No variables here');
      });
    });
  });

  describe('buildTemplateVars', () => {
    describe('with full credentials', () => {
      test('builds template vars with complete credentials (duo provider, non-prod, clientId known)', () => {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'duo',
          appType: 'web-app',
          authFlow: 'auth-code-server',
          framework: 'sveltekit',
          duoEnvironment: 'non-prod',
          credentials: {
            clientId: 'duo-client-id',
            clientSecret: 'duo-client-secret',
          },
        };

        const vars = buildTemplateVars(config, '/projects/my-sveltekit-app');

        expect(vars.PROJECT_NAME).toBe('my-sveltekit-app');
        expect(vars.CISCO_CLIENT_ID).toBe('duo-client-id');
        expect(vars.CISCO_CLIENT_SECRET).toBe('duo-client-secret');
        expect(vars.CISCO_DISCOVERY_URL).toBe(
          'https://sso-345c0691.sso.duosecurity.com/oidc/duo-client-id/.well-known/openid-configuration'
        );
        expect(vars.CISCO_CALLBACK_PATH).toBe('/auth/callback');
        expect(vars.CISCO_LOGOUT_PATH).toBe('/auth/logout');
        expect(vars.AUDIENCE_LABEL).toBe('Workforce');
        expect(vars.PROVIDER_LABEL).toBe('Workforce DUO');
        expect(vars.FLOW_LABEL).toBe('auth-code-server');
        expect(vars.FRAMEWORK_LABEL).toBe('sveltekit');
      });

      test('builds correct discovery URL for duo prod environment', () => {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'duo',
          appType: 'web-app',
          authFlow: 'auth-code-server',
          framework: 'sveltekit',
          duoEnvironment: 'prod',
          credentials: {
            clientId: 'prod-client-id',
            clientSecret: 'prod-secret',
          },
        };

        const vars = buildTemplateVars(config, '/projects/prod-app');

        expect(vars.CISCO_DISCOVERY_URL).toBe(
          'https://sso-dbbfec7f.sso.duosecurity.com/oidc/prod-client-id/.well-known/openid-configuration'
        );
      });

      test('explicit discoveryUrl overrides duoEnvironment derivation', () => {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'duo',
          appType: 'web-app',
          authFlow: 'auth-code-server',
          framework: 'sveltekit',
          duoEnvironment: 'non-prod',
          credentials: {
            clientId: 'duo-client-id',
            clientSecret: 'duo-client-secret',
            discoveryUrl: 'https://custom-discovery.example.com',
          },
        };

        const vars = buildTemplateVars(config, '/projects/my-sveltekit-app');

        expect(vars.CISCO_DISCOVERY_URL).toBe('https://custom-discovery.example.com');
      });

      test('builds template vars with complete credentials (okta provider)', () => {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'okta',
          appType: 'web-app',
          authFlow: 'auth-code-server',
          framework: 'nextjs',
          credentials: {
            clientId: 'okta-client-id',
            clientSecret: 'okta-client-secret',
            discoveryUrl: 'https://okta-discovery.example.com',
          },
        };

        const vars = buildTemplateVars(config, '/projects/my-nextjs-app');

        expect(vars.CISCO_CLIENT_ID).toBe('okta-client-id');
        expect(vars.CISCO_CLIENT_SECRET).toBe('okta-client-secret');
        expect(vars.CISCO_DISCOVERY_URL).toBe('https://okta-discovery.example.com');
        expect(vars.PROVIDER_LABEL).toBe('Workforce Okta');
      });

      test('builds template vars for non-workforce provider', () => {
        const config: AuthConfig = {
          audience: 'non-workforce',
          provider: 'non-workforce',
          appType: 'api',
          authFlow: 'client-credentials',
          framework: 'vanilla',
          credentials: {
            clientId: 'nw-client-id',
            clientSecret: 'nw-client-secret',
          },
        };

        const vars = buildTemplateVars(config, '/projects/api-client-lib');

        expect(vars.PROJECT_NAME).toBe('api-client-lib');
        expect(vars.CISCO_CLIENT_ID).toBe('nw-client-id');
        expect(vars.CISCO_CLIENT_SECRET).toBe('nw-client-secret');
        expect(vars.AUDIENCE_LABEL).toBe('Non-Workforce');
        expect(vars.PROVIDER_LABEL).toBe('Non-Workforce');
        expect(vars.FLOW_LABEL).toBe('client-credentials');
        expect(vars.FRAMEWORK_LABEL).toBe('vanilla');
      });
    });

    describe('without credentials (defaults)', () => {
      test('uses placeholder discovery URL when duo env and clientId not provided', () => {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'duo',
          appType: 'web-app',
          authFlow: 'auth-code-server',
          framework: 'sveltekit',
        };

        const vars = buildTemplateVars(config, '/projects/default-creds-app');

        expect(vars.CISCO_CLIENT_ID).toBe('your-client-id');
        expect(vars.CISCO_CLIENT_SECRET).toBe('your-client-secret');
        expect(vars.CISCO_DISCOVERY_URL).toContain('sso.duosecurity.com');
      });

      test('uses env-only placeholder when duoEnvironment known but clientId missing', () => {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'duo',
          appType: 'web-app',
          authFlow: 'auth-code-server',
          framework: 'sveltekit',
          duoEnvironment: 'non-prod',
        };

        const vars = buildTemplateVars(config, '/projects/env-only-app');

        expect(vars.CISCO_DISCOVERY_URL).toBe(
          'https://sso-345c0691.sso.duosecurity.com/oidc/your-client-id/.well-known/openid-configuration'
        );
      });

      test('uses default values only for missing credential fields', () => {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'duo',
          appType: 'web-app',
          authFlow: 'auth-code-server',
          framework: 'sveltekit',
          duoEnvironment: 'non-prod',
          credentials: {
            clientId: 'provided-client-id',
          },
        };

        const vars = buildTemplateVars(config, '/projects/partial-creds-app');

        expect(vars.CISCO_CLIENT_ID).toBe('provided-client-id');
        expect(vars.CISCO_CLIENT_SECRET).toBe('your-client-secret');
        expect(vars.CISCO_DISCOVERY_URL).toBe(
          'https://sso-345c0691.sso.duosecurity.com/oidc/provided-client-id/.well-known/openid-configuration'
        );
      });
    });

    describe('audience and provider labels', () => {
      test('sets correct labels for workforce audience', () => {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'duo',
          appType: 'web-app',
          authFlow: 'auth-code-server',
          framework: 'sveltekit',
        };

        const vars = buildTemplateVars(config, '/projects/test-app');
        expect(vars.AUDIENCE_LABEL).toBe('Workforce');
      });

      test('sets correct labels for non-workforce audience', () => {
        const config: AuthConfig = {
          audience: 'non-workforce',
          provider: 'non-workforce',
          appType: 'api',
          authFlow: 'client-credentials',
          framework: 'vanilla',
        };

        const vars = buildTemplateVars(config, '/projects/test-app');
        expect(vars.AUDIENCE_LABEL).toBe('Non-Workforce');
      });

      test('sets correct provider label for okta', () => {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'okta',
          appType: 'web-app',
          authFlow: 'auth-code-server',
          framework: 'sveltekit',
        };

        const vars = buildTemplateVars(config, '/projects/test-app');
        expect(vars.PROVIDER_LABEL).toBe('Workforce Okta');
      });
    });

    describe('frameworks and auth flows', () => {
      test('handles all supported frameworks', () => {
        const frameworks: Array<AuthConfig['framework']> = ['sveltekit', 'nextjs', 'react-router', 'tanstack', 'react-spa', 'vanilla'];

        frameworks.forEach((framework) => {
          const config: AuthConfig = {
            audience: 'workforce',
            provider: 'duo',
            appType: 'web-app',
            authFlow: 'auth-code-server',
            framework,
          };

          const vars = buildTemplateVars(config, '/projects/test-app');
          expect(vars.FRAMEWORK_LABEL).toBe(framework);
        });
      });

      test('handles all supported auth flows', () => {
        const flows: Array<AuthConfig['authFlow']> = ['auth-code-server', 'auth-code-pkce', 'client-credentials', 'saml'];

        flows.forEach((flow) => {
          const config: AuthConfig = {
            audience: 'workforce',
            provider: 'duo',
            appType: 'web-app',
            authFlow: flow,
            framework: 'sveltekit',
          };

          const vars = buildTemplateVars(config, '/projects/test-app');
          expect(vars.FLOW_LABEL).toBe(flow);
        });
      });
    });

    describe('PROJECT_NAME derivation', () => {
      test('derives PROJECT_NAME from basename of cwd', () => {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'duo',
          appType: 'web-app',
          authFlow: 'auth-code-server',
          framework: 'sveltekit',
        };

        const vars = buildTemplateVars(config, '/home/user/projects/my-awesome-app');
        expect(vars.PROJECT_NAME).toBe('my-awesome-app');
      });

      test('handles single-segment cwd path', () => {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'duo',
          appType: 'web-app',
          authFlow: 'auth-code-server',
          framework: 'sveltekit',
        };

        const vars = buildTemplateVars(config, '/my-app');
        expect(vars.PROJECT_NAME).toBe('my-app');
      });
    });

    describe('native app redirect URIs (non-workforce OIDC)', () => {
      test('uses first loginRedirectUri as CISCO_CALLBACK_PATH', () => {
        const config: AuthConfig = {
          audience: 'non-workforce',
          provider: 'non-workforce',
          appType: 'native',
          authFlow: 'auth-code-pkce',
          framework: 'vanilla',
          grantTypes: ['authorization_code_pkce'],
          redirectUris: {
            loginRedirectUris: ['myapp://callback'],
          },
        };

        const vars = buildTemplateVars(config, '/projects/native-app');
        expect(vars.CISCO_CALLBACK_PATH).toBe('myapp://callback');
        expect(vars.CISCO_REDIRECT_URIS).toBe('myapp://callback');
        expect(vars.CISCO_LOGOUT_REDIRECT_URIS).toBe('');
        expect(vars.CISCO_INITIATE_LOGIN_URI).toBe('');
      });

      test('joins multiple loginRedirectUris with comma in CISCO_REDIRECT_URIS', () => {
        const config: AuthConfig = {
          audience: 'non-workforce',
          provider: 'non-workforce',
          appType: 'native',
          authFlow: 'auth-code-pkce',
          framework: 'vanilla',
          grantTypes: ['authorization_code_pkce', 'refresh_token'],
          redirectUris: {
            loginRedirectUris: ['myapp://callback', 'https://localhost:3000/auth/callback'],
          },
        };

        const vars = buildTemplateVars(config, '/projects/native-app');
        expect(vars.CISCO_CALLBACK_PATH).toBe('myapp://callback');
        expect(vars.CISCO_REDIRECT_URIS).toBe('myapp://callback,https://localhost:3000/auth/callback');
      });

      test('populates logout redirect URIs and initiate login URI when provided', () => {
        const config: AuthConfig = {
          audience: 'non-workforce',
          provider: 'non-workforce',
          appType: 'native',
          authFlow: 'auth-code-pkce',
          framework: 'vanilla',
          grantTypes: ['authorization_code_pkce', 'device_authorization', 'refresh_token'],
          redirectUris: {
            loginRedirectUris: ['myapp://callback'],
            logoutRedirectUris: ['myapp://logout'],
            initiateLoginUri: 'https://myapp.example.com/login',
          },
        };

        const vars = buildTemplateVars(config, '/projects/native-app');
        expect(vars.CISCO_LOGOUT_REDIRECT_URIS).toBe('myapp://logout');
        expect(vars.CISCO_INITIATE_LOGIN_URI).toBe('https://myapp.example.com/login');
      });

      test('multiple logout redirect URIs are joined with comma', () => {
        const config: AuthConfig = {
          audience: 'non-workforce',
          provider: 'non-workforce',
          appType: 'native',
          authFlow: 'auth-code-pkce',
          framework: 'vanilla',
          grantTypes: ['authorization_code_pkce'],
          redirectUris: {
            loginRedirectUris: ['myapp://callback'],
            logoutRedirectUris: ['myapp://logout', 'https://localhost:3000/logout'],
          },
        };

        const vars = buildTemplateVars(config, '/projects/native-app');
        expect(vars.CISCO_LOGOUT_REDIRECT_URIS).toBe('myapp://logout,https://localhost:3000/logout');
        expect(vars.CISCO_INITIATE_LOGIN_URI).toBe('');
      });

      test('non-native app defaults to /auth/callback for CISCO_REDIRECT_URIS', () => {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'duo',
          appType: 'web-app',
          authFlow: 'auth-code-server',
          framework: 'sveltekit',
          duoEnvironment: 'non-prod',
        };

        const vars = buildTemplateVars(config, '/projects/web-app');
        expect(vars.CISCO_CALLBACK_PATH).toBe('/auth/callback');
        expect(vars.CISCO_REDIRECT_URIS).toBe('/auth/callback');
        expect(vars.CISCO_LOGOUT_REDIRECT_URIS).toBe('');
        expect(vars.CISCO_INITIATE_LOGIN_URI).toBe('');
      });
    });

    describe('saml web app (integration === saml)', () => {
      test('populates SAML fields when samlConfig is provided', () => {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'duo',
          appType: 'web-app',
          integration: 'saml',
          authFlow: 'saml',
          framework: 'sveltekit',
          duoEnvironment: 'non-prod',
          samlConfig: {
            entityId: 'https://myapp.example.com/saml/metadata',
            acsUrls: ['https://myapp.example.com/saml/acs'],
            nameIdFormat: 'emailAddress',
            appUsername: 'email',
          },
        };
        const vars = buildTemplateVars(config, '/projects/saml-app');
        expect(vars.CISCO_SAML_ENTITY_ID).toBe('https://myapp.example.com/saml/metadata');
        expect(vars.CISCO_SAML_ACS_URL).toBe('https://myapp.example.com/saml/acs');
        expect(vars.CISCO_SAML_ACS_URLS).toBe('https://myapp.example.com/saml/acs');
        expect(vars.CISCO_SAML_NAME_ID_FORMAT).toBe('emailAddress');
        expect(vars.CISCO_SAML_APP_USERNAME).toBe('email');
        expect(vars.CISCO_SAML_RELAY_STATE).toBe('');
        expect(vars.CISCO_SAML_SLO_URL).toBe('');
      });

      test('populates multiple ACS URLs comma-separated', () => {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'duo',
          appType: 'web-app',
          integration: 'saml',
          authFlow: 'saml',
          framework: 'sveltekit',
          duoEnvironment: 'non-prod',
          samlConfig: {
            entityId: 'https://myapp.example.com/saml/metadata',
            acsUrls: ['https://myapp.example.com/saml/acs', 'https://myapp.example.com/saml/acs2'],
            nameIdFormat: 'persistent',
            appUsername: 'username',
          },
        };
        const vars = buildTemplateVars(config, '/projects/saml-app');
        expect(vars.CISCO_SAML_ACS_URL).toBe('https://myapp.example.com/saml/acs');
        expect(vars.CISCO_SAML_ACS_URLS).toBe('https://myapp.example.com/saml/acs,https://myapp.example.com/saml/acs2');
      });

      test('populates optional relayState and sloUrl when provided', () => {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'duo',
          appType: 'web-app',
          integration: 'saml',
          authFlow: 'saml',
          framework: 'sveltekit',
          duoEnvironment: 'prod',
          samlConfig: {
            entityId: 'urn:myapp:saml',
            acsUrls: ['https://myapp.example.com/saml/acs'],
            nameIdFormat: 'transient',
            appUsername: 'emailPrefix',
            defaultRelayState: '/dashboard',
            sloUrl: 'https://myapp.example.com/saml/slo',
          },
        };
        const vars = buildTemplateVars(config, '/projects/saml-app');
        expect(vars.CISCO_SAML_RELAY_STATE).toBe('/dashboard');
        expect(vars.CISCO_SAML_SLO_URL).toBe('https://myapp.example.com/saml/slo');
      });

      test('all SAML fields default to empty string when samlConfig is absent', () => {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'duo',
          appType: 'web-app',
          authFlow: 'auth-code-server',
          framework: 'sveltekit',
          duoEnvironment: 'non-prod',
        };
        const vars = buildTemplateVars(config, '/projects/oidc-app');
        expect(vars.CISCO_SAML_ENTITY_ID).toBe('');
        expect(vars.CISCO_SAML_ACS_URL).toBe('');
        expect(vars.CISCO_SAML_ACS_URLS).toBe('');
        expect(vars.CISCO_SAML_RELAY_STATE).toBe('');
        expect(vars.CISCO_SAML_SLO_URL).toBe('');
        expect(vars.CISCO_SAML_NAME_ID_FORMAT).toBe('');
        expect(vars.CISCO_SAML_APP_USERNAME).toBe('');
      });

      test('uses default OIDC claim mapping values when mapping is not provided', () => {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'duo',
          appType: 'web-app',
          integration: 'openid',
          authFlow: 'auth-code-server',
          framework: 'nextjs',
          duoEnvironment: 'non-prod',
        };

        const vars = buildTemplateVars(config, '/projects/oidc-defaults-app');
        expect(vars.CISCO_OIDC_SCOPE).toBe('openid profile email');
        expect(vars.CISCO_OIDC_CLAIM_FIRST_NAME).toBe('given_name');
        expect(vars.CISCO_OIDC_CLAIM_FULL_NAME).toBe('name');
        expect(vars.CISCO_OIDC_CLAIM_LAST_NAME).toBe('family_name');
        expect(vars.CISCO_OIDC_CLAIM_USER_NAME).toBe('preferred_username');
        expect(vars.CISCO_OIDC_CLAIM_EMAIL).toBe('email');
        expect(vars.CISCO_OIDC_CLAIM_GROUPS).toBe('groups');
        expect(vars.CISCO_OIDC_GROUPS_FILTER).toBe('');
      });

      test('uses custom OIDC claim mapping values when provided', () => {
        const config: AuthConfig = {
          audience: 'workforce',
          provider: 'duo',
          appType: 'web-app',
          integration: 'openid',
          authFlow: 'auth-code-server',
          framework: 'nextjs',
          duoEnvironment: 'non-prod',
          oidcClaimMapping: {
            scopes: ['openid', 'profile', 'email', 'groups'],
            firstNameClaim: 'first_name',
            fullNameClaim: 'full_name',
            lastNameClaim: 'last_name',
            userNameClaim: 'user_name',
            emailClaim: 'mail',
            displayNameClaim: 'display_name',
            memberOfClaim: 'member_of',
            companyClaim: 'company_name',
            telephoneNumberClaim: 'phone',
            managerClaim: 'manager_name',
            titleClaim: 'job_title',
            groupsClaim: 'group_list',
            groupsFilter: 'eng-',
          },
        };

        const vars = buildTemplateVars(config, '/projects/oidc-custom-app');
        expect(vars.CISCO_OIDC_SCOPE).toBe('openid profile email groups');
        expect(vars.CISCO_OIDC_CLAIM_FIRST_NAME).toBe('first_name');
        expect(vars.CISCO_OIDC_CLAIM_FULL_NAME).toBe('full_name');
        expect(vars.CISCO_OIDC_CLAIM_LAST_NAME).toBe('last_name');
        expect(vars.CISCO_OIDC_CLAIM_USER_NAME).toBe('user_name');
        expect(vars.CISCO_OIDC_CLAIM_EMAIL).toBe('mail');
        expect(vars.CISCO_OIDC_CLAIM_COMPANY).toBe('company_name');
        expect(vars.CISCO_OIDC_CLAIM_TELEPHONE_NUMBER).toBe('phone');
        expect(vars.CISCO_OIDC_CLAIM_MANAGER).toBe('manager_name');
        expect(vars.CISCO_OIDC_CLAIM_TITLE).toBe('job_title');
        expect(vars.CISCO_OIDC_CLAIM_GROUPS).toBe('group_list');
        expect(vars.CISCO_OIDC_GROUPS_FILTER).toBe('eng-');
      });
    });

  });

  describe('processTemplateFile', () => {
    test('reads file and applies variable substitution', () => {
      const testFile = resolve(TEST_DIR, 'template.txt');
      const content = 'Project: {{PROJECT_NAME}}\nClient: {{CISCO_CLIENT_ID}}';
      writeFileSync(testFile, content, 'utf8');

      const vars: TemplateVars = {
        PROJECT_NAME: 'test-project',
        CISCO_CLIENT_ID: 'test-client',
        CISCO_CLIENT_SECRET: 'test-secret',
        CISCO_DISCOVERY_URL: 'https://discovery.test.com',
        CISCO_CALLBACK_PATH: '/auth/callback',
        CISCO_LOGOUT_PATH: '/auth/logout',
        CISCO_REDIRECT_URIS: '/auth/callback',
        CISCO_LOGOUT_REDIRECT_URIS: '',
        CISCO_INITIATE_LOGIN_URI: '',
        AUDIENCE_LABEL: 'Test',
        PROVIDER_LABEL: 'Test',
        FLOW_LABEL: 'test-flow',
        FRAMEWORK_LABEL: 'test-framework',
        CISCO_SAML_ENTITY_ID: '',
        CISCO_SAML_ACS_URL: '',
        CISCO_SAML_ACS_URLS: '',
        CISCO_SAML_RELAY_STATE: '',
        CISCO_SAML_SLO_URL: '',
        CISCO_SAML_NAME_ID_FORMAT: '',
        CISCO_SAML_APP_USERNAME: '',
      };

      const result = processTemplateFile(testFile, vars);

      expect(result).toBe('Project: test-project\nClient: test-client');
    });

    test('throws when file has missing substitution variables', () => {
      const testFile = resolve(TEST_DIR, 'missing-vars.txt');
      const content = 'Value: {{UNKNOWN_VAR}}';
      writeFileSync(testFile, content, 'utf8');

      const vars: TemplateVars = {
        PROJECT_NAME: 'test',
        CISCO_CLIENT_ID: 'c1',
        CISCO_CLIENT_SECRET: 'cs',
        CISCO_DISCOVERY_URL: 'd1',
        CISCO_CALLBACK_PATH: 'cb',
        CISCO_LOGOUT_PATH: 'lo',
        CISCO_REDIRECT_URIS: 'cb',
        CISCO_LOGOUT_REDIRECT_URIS: '',
        CISCO_INITIATE_LOGIN_URI: '',
        AUDIENCE_LABEL: 'au',
        PROVIDER_LABEL: 'pr',
        FLOW_LABEL: 'fl',
        FRAMEWORK_LABEL: 'fr',
        CISCO_SAML_ENTITY_ID: '',
        CISCO_SAML_ACS_URL: '',
        CISCO_SAML_ACS_URLS: '',
        CISCO_SAML_RELAY_STATE: '',
        CISCO_SAML_SLO_URL: '',
        CISCO_SAML_NAME_ID_FORMAT: '',
        CISCO_SAML_APP_USERNAME: '',
      };

      expect(() => processTemplateFile(testFile, vars)).toThrow('Missing substitution variables: UNKNOWN_VAR');
    });

    test('handles multiline template files', () => {
      const testFile = resolve(TEST_DIR, 'multiline.ts');
      const content = `import { auth } from '{{CISCO_DISCOVERY_URL}}';

const config = {
  clientId: '{{CISCO_CLIENT_ID}}',
  clientSecret: '{{CISCO_CLIENT_SECRET}}',
  projectName: '{{PROJECT_NAME}}',
};

export default config;`;
      writeFileSync(testFile, content, 'utf8');

      const vars: TemplateVars = {
        PROJECT_NAME: 'my-app',
        CISCO_CLIENT_ID: 'client-123',
        CISCO_CLIENT_SECRET: 'secret-456',
        CISCO_DISCOVERY_URL: 'https://discovery.example.com',
        CISCO_CALLBACK_PATH: '/auth/callback',
        CISCO_LOGOUT_PATH: '/auth/logout',
        CISCO_REDIRECT_URIS: '/auth/callback',
        CISCO_LOGOUT_REDIRECT_URIS: '',
        CISCO_INITIATE_LOGIN_URI: '',
        AUDIENCE_LABEL: 'Workforce',
        PROVIDER_LABEL: 'DUO',
        FLOW_LABEL: 'auth-code-server',
        FRAMEWORK_LABEL: 'sveltekit',
        CISCO_SAML_ENTITY_ID: '',
        CISCO_SAML_ACS_URL: '',
        CISCO_SAML_ACS_URLS: '',
        CISCO_SAML_RELAY_STATE: '',
        CISCO_SAML_SLO_URL: '',
        CISCO_SAML_NAME_ID_FORMAT: '',
        CISCO_SAML_APP_USERNAME: '',
      };

      const result = processTemplateFile(testFile, vars);

      expect(result).toContain("const config = {");
      expect(result).toContain("clientId: 'client-123',");
      expect(result).toContain("projectName: 'my-app',");
      expect(result).toContain("import { auth } from 'https://discovery.example.com';");
    });

    test('preserves file content unchanged when no variables present', () => {
      const testFile = resolve(TEST_DIR, 'no-vars.txt');
      const content = 'This file has no variables to substitute.';
      writeFileSync(testFile, content, 'utf8');

      const vars: TemplateVars = {
        PROJECT_NAME: 'my-app',
        CISCO_CLIENT_ID: 'c1',
        CISCO_CLIENT_SECRET: 'cs',
        CISCO_DISCOVERY_URL: 'd1',
        CISCO_CALLBACK_PATH: 'cb',
        CISCO_LOGOUT_PATH: 'lo',
        CISCO_REDIRECT_URIS: 'cb',
        CISCO_LOGOUT_REDIRECT_URIS: '',
        CISCO_INITIATE_LOGIN_URI: '',
        AUDIENCE_LABEL: 'au',
        PROVIDER_LABEL: 'pr',
        FLOW_LABEL: 'fl',
        FRAMEWORK_LABEL: 'fr',
        CISCO_SAML_ENTITY_ID: '',
        CISCO_SAML_ACS_URL: '',
        CISCO_SAML_ACS_URLS: '',
        CISCO_SAML_RELAY_STATE: '',
        CISCO_SAML_SLO_URL: '',
        CISCO_SAML_NAME_ID_FORMAT: '',
        CISCO_SAML_APP_USERNAME: '',
      };

      const result = processTemplateFile(testFile, vars);

      expect(result).toBe(content);
    });
  });
});
