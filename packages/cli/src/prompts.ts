import * as p from '@clack/prompts';
import { detectFramework, detectSrcDir, detectPackageManager } from './detect.js';
import { detectFrameworkWithAI } from './detect-agent.js';
import { deriveAuthFlow } from './types.js';
import { getFrameworkConfig, getFrameworkSelectOptions } from './lib/framework-config.js';
import type { AuthConfig, DuoEnvironment, Framework, GrantType, ProjectInfo, RedirectUris, SamlConfig, SamlNameIdFormat, SamlAppUsername } from './types.js';

export async function collectAuthConfig(
  cwd: string,
): Promise<{ config: AuthConfig; projectInfo: ProjectInfo }> {
  const detected = detectFramework(cwd);
  let framework: Framework;

  if (detected?.confidence === 'certain') {
    // High-confidence code detection — just confirm with user
    p.log.info(`Detected framework: ${detected.framework}`);
    const confirmed = await p.confirm({
      message: `Add Cisco auth to this ${detected.framework} project?`,
      initialValue: true,
    });
    if (!confirmed || p.isCancel(confirmed)) {
      p.cancel('Setup cancelled.');
      process.exit(0);
    }
    framework = detected.framework;

  } else if (detected?.confidence === 'likely' || detected?.confidence === 'ambiguous') {
    // Low-confidence detection — try AI to resolve, then ask user
    let aiResult = null;
    if (process.env.ANTHROPIC_API_KEY) {
      const spinner = p.spinner();
      spinner.start('Analyzing project structure...');
      aiResult = await detectFrameworkWithAI(cwd);
      spinner.stop(aiResult ? `AI identified: ${aiResult.framework}` : 'Analysis complete');
    }

    const suggestion = aiResult?.framework ?? detected.framework;
    const hint = aiResult
      ? `AI: ${aiResult.reasoning}`
      : `Signal: ${detected.signal}`;

    p.log.info(`Framework suggestion: ${suggestion}`);
    if (hint) p.log.message(hint);

    const confirmed = await p.confirm({
      message: `Use ${suggestion} as the framework?`,
      initialValue: true,
    });
    if (p.isCancel(confirmed)) {
      p.cancel('Setup cancelled.');
      process.exit(0);
    }

    if (confirmed) {
      framework = suggestion;
    } else {
      // User rejected suggestion — fall through to manual selection
      const selected = await p.select({
        message: 'Which framework is this project using?',
        options: getFrameworkSelectOptions(),
      });
      if (p.isCancel(selected)) {
        p.cancel('Setup cancelled.');
        process.exit(0);
      }
      framework = selected as Framework;
    }

  } else {
    // Nothing detected — manual selection
    const selected = await p.select({
      message: 'Which framework is this project using?',
      options: getFrameworkSelectOptions(),
    });
    if (p.isCancel(selected)) {
      p.cancel('Setup cancelled.');
      process.exit(0);
    }
    framework = selected as Framework;
  }

  const srcDir = detectSrcDir(cwd, framework);
  const packageManager = detectPackageManager(cwd);
  const projectInfo: ProjectInfo = { framework, srcDir, packageManager };

  const answers = await p.group(
    {
      audience: () =>
        p.select({
          message: 'What is your user audience?',
          options: [
            { value: 'workforce', label: 'Workforce', hint: 'Cisco employees — uses DUO or Okta' },
            {
              value: 'non-workforce',
              label: 'Non-Workforce',
              hint: 'External users, partners, customers',
            },
          ],
        }),

      provider: ({ results }) => {
        if (results.audience === 'workforce') {
          return p.select({
            message: 'Which identity platform?',
            options: [
              {
                value: 'duo',
                label: 'Workforce DUO',
                hint: 'SSO with Duo MFA — most common for internal apps',
              },
              {
                value: 'okta',
                label: 'Workforce Okta',
                hint: 'ONLY if APIs exposed via Mashery or Mulesoft',
              },
            ],
          });
        }
        return Promise.resolve('non-workforce' as const);
      },

      appType: ({ results }) => {
        if (results.provider === 'okta') {
          p.note(
            'Workforce Okta only supports API-to-API patterns (Mashery/Mulesoft).',
            'Constraint',
          );
          return Promise.resolve('api' as const);
        }
        return p.select({
          message: 'What type of application are you building?',
          options: [
            { value: 'web-app', label: 'Web App', hint: 'Server-rendered, confidential client' },
            { value: 'spa', label: 'SPA', hint: 'Single Page Application, runs in browser' },
            { value: 'api', label: 'API', hint: 'Machine-to-machine, no user login' },
            ...(results.audience === 'non-workforce'
              ? [{ value: 'native', label: 'Native App', hint: 'Desktop/mobile, non-http redirect' }]
              : []),
          ],
        });
      },

      integration: ({ results }) => {
        if (results.appType !== 'web-app') return Promise.resolve(undefined);
        return p.select({
          message: 'Which integration protocol?',
          options: [
            {
              value: 'openid',
              label: 'OpenID Connect',
              hint: 'Recommended — token-based, modern',
            },
            {
              value: 'saml',
              label: 'SAML',
              hint: 'Legacy — use only if required by your IdP config',
            },
          ],
        });
      },

      apiPattern: ({ results }) => {
        if (results.provider !== 'okta') return Promise.resolve(undefined);
        return p.select({
          message: 'Which API gateway?',
          options: [
            { value: 'mashery', label: 'Mashery' },
            { value: 'mulesoft', label: 'Mulesoft' },
          ],
        });
      },

      duoEnvironment: ({ results }) => {
        if (results.provider !== 'duo') return Promise.resolve(undefined);
        return p.select({
          message: 'Which Duo environment was the app registered in?',
          options: [
            {
              value: 'non-prod',
              label: 'Non-Production',
              hint: 'sso-345c0691.sso.duosecurity.com — myid-sso.cisco.com non-prod apps',
            },
            {
              value: 'prod',
              label: 'Production',
              hint: 'sso-dbbfec7f.sso.duosecurity.com — myid-sso.cisco.com prod apps',
            },
          ],
        });
      },

      // ── Native App (non-workforce OIDC) ─────────────────────────────────────
      // Grant types: PKCE is always required; Device Auth and Refresh Token are optional.
      grantTypes: ({ results }) => {
        if (results.appType !== 'native') return Promise.resolve(undefined);
        return p.multiselect<GrantType>({
          message: 'Select grant types (Authorization Code + PKCE is required):',
          options: [
            {
              value: 'authorization_code_pkce',
              label: 'Authorization Code + PKCE',
              hint: 'Required — always enabled for native apps',
            },
            {
              value: 'device_authorization',
              label: 'Device Authorization',
              hint: 'Optional — for headless or CLI device flows',
            },
            {
              value: 'refresh_token',
              label: 'Refresh Token',
              hint: 'Optional — enables long-lived user sessions',
            },
          ],
          initialValues: ['authorization_code_pkce'],
          required: true,
        });
      },

      // Login Redirect URIs — required for native apps, comma-separated input.
      loginRedirectUris: ({ results }) => {
        if (results.appType !== 'native') return Promise.resolve(undefined);
        return p.text({
          message: 'Login Redirect URI(s) — comma-separated:',
          placeholder: 'myapp://callback,https://localhost:3000/auth/callback',
          validate: (v) => {
            const uris = v.split(',').map((s) => s.trim()).filter(Boolean);
            if (uris.length === 0) return 'At least one Login Redirect URI is required.';
          },
        });
      },

      // Initiate Login URI — optional (Okta-initiated SSO).
      initiateLoginUri: ({ results }) => {
        if (results.appType !== 'native') return Promise.resolve(undefined);
        return p.text({
          message: 'Initiate Login URI (optional — leave blank to skip):',
          placeholder: 'https://myapp.example.com/login',
        });
      },

      // Logout Redirect URIs — optional, comma-separated.
      logoutRedirectUris: ({ results }) => {
        if (results.appType !== 'native') return Promise.resolve(undefined);
        return p.text({
          message: 'Logout Redirect URI(s) — comma-separated (optional, leave blank to skip):',
          placeholder: 'myapp://logout,https://localhost:3000/auth/logout',
        });
      },

      // ── SAML Web Application ───────────────────────────────────────────
      // Prompts shown only when the user selected integration === 'saml'.

      // Audience URI / Entity ID — the SP's unique identifier registered with the IdP.
      samlEntityId: ({ results }) => {
        if (results.integration !== 'saml') return Promise.resolve(undefined);
        return p.text({
          message: 'Audience URI (Entity ID):',
          placeholder: 'https://yourapp.example.com/saml/metadata',

          validate: (v) => {
            if (!v.trim()) return 'Audience URI is required.';
          },
        });
      },

      // ACS URLs — one or more endpoints where the IdP POSTs SAML assertions.
      // Comma-separated; the first is the default ACS URL.
      samlAcsUrls: ({ results }) => {
        if (results.integration !== 'saml') return Promise.resolve(undefined);
        return p.text({
          message: 'Assertion Consumer Service (ACS) URL(s) — comma-separated:',
          placeholder: 'https://yourapp.example.com/saml/acs',

          validate: (v) => {
            const urls = v.split(',').map((s) => s.trim()).filter(Boolean);
            if (urls.length === 0) return 'At least one ACS URL is required.';
          },
        });
      },

      // Default RelayState — optional opaque string returned with the SAML response.
      samlDefaultRelayState: ({ results }) => {
        if (results.integration !== 'saml') return Promise.resolve(undefined);
        return p.text({
          message: 'Default RelayState (optional — leave blank to skip):',
          placeholder: 'e.g. /dashboard or a CSRF token',

        });
      },

      // Single Logout URL — optional; configurable without a signing certificate.
      samlSloUrl: ({ results }) => {
        if (results.integration !== 'saml') return Promise.resolve(undefined);
        return p.text({
          message: 'Single Logout Service URL (optional — leave blank to skip):',
          placeholder: 'https://yourapp.example.com/saml/slo',

        });
      },

      // NameID Format — required enum.
      samlNameIdFormat: ({ results }) => {
        if (results.integration !== 'saml') return Promise.resolve(undefined);
        return p.select<SamlNameIdFormat>({
          message: 'Name ID Format:',
          options: [
            {
              value: 'emailAddress',
              label: 'Email Address',
              hint: 'Most common — NameID is the user’s email (recommended)',
            },
            {
              value: 'unspecified',
              label: 'Unspecified',
              hint: 'IdP decides the format',
            },
            {
              value: 'persistent',
              label: 'Persistent',
              hint: 'Stable opaque identifier — never reused across sessions',
            },
            {
              value: 'transient',
              label: 'Transient',
              hint: 'Temporary per-session identifier — not stored',
            },
            {
              value: 'x509SubjectName',
              label: 'x509 Subject Name',
              hint: 'Rare — only if IdP requires X.509 certificate subject name',
            },
          ],
        });
      },

      // Application Username — required enum; determines the NameID value.
      samlAppUsername: ({ results }) => {
        if (results.integration !== 'saml') return Promise.resolve(undefined);
        return p.select<SamlAppUsername>({
          message: 'Application Username (controls what value is sent as the NameID):',
          options: [
            {
              value: 'email',
              label: 'Email',
              hint: 'User’s email address (most common)',
            },
            {
              value: 'username',
              label: 'Username',
              hint: 'Full Okta username (often the email)',
            },
            {
              value: 'usernamePrefix',
              label: 'Username Prefix',
              hint: 'Portion before ‘@’ in the Okta username',
            },
            {
              value: 'emailPrefix',
              label: 'Email Prefix',
              hint: 'Portion before ‘@’ in the email',
            },
            {
              value: 'custom',
              label: 'Custom',
              hint: 'Admin-defined expression — configure in the IdP portal',
            },
            {
              value: 'none',
              label: 'NONE',
              hint: 'No username sent in the SAML assertion',
            },
          ],
        });
      },

      provideCredentials: () =>
        p.confirm({
          message: 'Do you want to provide credentials now? (written to .env.local only)',
          initialValue: false,
        }),

      clientId: ({ results }) => {
        if (!results.provideCredentials) return Promise.resolve(undefined);
        const hint =
          results.provider === 'duo'
            ? 'Also used to construct your Duo discovery URL'
            : 'your-client-id';
        return p.text({ message: 'CLIENT_ID:', placeholder: hint });
      },

      clientSecret: ({ results }) => {
        if (!results.provideCredentials) return Promise.resolve(undefined);
        return p.password({ message: 'CLIENT_SECRET (masked):' });
      },
    },
    {
      onCancel: () => {
        p.cancel('Setup cancelled.');
        process.exit(0);
      },
    },
  );

  const partialConfig = {
    audience: answers.audience as AuthConfig['audience'],
    provider: answers.provider as AuthConfig['provider'],
    appType: answers.appType as AuthConfig['appType'],
    integration: answers.integration as AuthConfig['integration'],
    apiPattern: answers.apiPattern as AuthConfig['apiPattern'],
    framework,
    credentials: answers.provideCredentials
      ? {
          clientId: answers.clientId ? String(answers.clientId) : undefined,
          clientSecret: answers.clientSecret ? String(answers.clientSecret) : undefined,
        }
      : undefined,
    duoEnvironment: answers.duoEnvironment as DuoEnvironment | undefined,
    grantTypes: answers.grantTypes as GrantType[] | undefined,
    redirectUris: ((): RedirectUris | undefined => {
      if (answers.appType !== 'native') return undefined;
      const rawLogin = String(answers.loginRedirectUris ?? '');
      const loginRedirectUris = rawLogin.split(',').map((s) => s.trim()).filter(Boolean);
      if (loginRedirectUris.length === 0) return undefined;
      const rawLogout = String(answers.logoutRedirectUris ?? '');
      const logoutRedirectUris = rawLogout.split(',').map((s) => s.trim()).filter(Boolean);
      const rawInitiate = String(answers.initiateLoginUri ?? '').trim();
      return {
        loginRedirectUris,
        ...(logoutRedirectUris.length > 0 ? { logoutRedirectUris } : {}),
        ...(rawInitiate ? { initiateLoginUri: rawInitiate } : {}),
      };
    })(),
    samlConfig: ((): SamlConfig | undefined => {
      if (answers.integration !== 'saml') return undefined;
      const rawAcsUrls = String(answers.samlAcsUrls ?? '');
      const acsUrls = rawAcsUrls.split(',').map((s) => s.trim()).filter(Boolean);
      if (acsUrls.length === 0) return undefined;
      const entityId = String(answers.samlEntityId ?? '').trim();
      if (!entityId) return undefined;
      const rawRelayState = String(answers.samlDefaultRelayState ?? '').trim();
      const rawSloUrl = String(answers.samlSloUrl ?? '').trim();
      return {
        entityId,
        acsUrls,
        nameIdFormat: answers.samlNameIdFormat as SamlNameIdFormat,
        appUsername: answers.samlAppUsername as SamlAppUsername,
        ...(rawRelayState ? { defaultRelayState: rawRelayState } : {}),
        ...(rawSloUrl ? { sloUrl: rawSloUrl } : {}),
      };
    })(),
  };

  return {
    config: { ...partialConfig, authFlow: deriveAuthFlow(partialConfig) },
    projectInfo,
  };
}
