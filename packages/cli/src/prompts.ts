import * as p from '@clack/prompts';
import { detectFramework, detectSrcDir, detectPackageManager } from './detect.js';
import { deriveAuthFlow } from './types.js';
import { getFrameworkSelectOptions } from './lib/framework-config.js';
import type {
  AuthConfig,
  DuoEnvironment,
  Framework,
  GrantType,
  OidcClaimMapping,
  OidcScope,
  ProjectInfo,
  RedirectUris,
  SamlConfig,
  SamlNameIdFormat,
  SamlAppUsername,
} from './types.js';
import { DEFAULT_OIDC_CLAIM_MAPPING, DEFAULT_OIDC_SCOPES } from './types.js';

const SELF_SERVICE_TOOL_URL = 'https://myid-sso.cisco.com/';

function hasScope(value: unknown, scope: OidcScope): boolean {
  return Array.isArray(value) && value.some((entry) => entry === scope);
}

function normalizeOidcScopes(value: unknown): OidcScope[] {
  if (!Array.isArray(value)) return [...DEFAULT_OIDC_SCOPES];

  const validScopes: OidcScope[] = [];
  for (const scope of value) {
    if (scope === 'openid' || scope === 'profile' || scope === 'email' || scope === 'groups') {
      validScopes.push(scope);
    }
  }

  if (validScopes.length === 0) return [...DEFAULT_OIDC_SCOPES];

  const uniqueScopes = [...new Set(validScopes)];
  return uniqueScopes;
}

async function confirmSelfServiceAppSetup(): Promise<void> {
  p.note(
    `Before continuing, make sure you created your Auth Server App in the Self-Service Tool:\n${SELF_SERVICE_TOOL_URL}`,
    'Prerequisite',
  );

  const hasApp = await p.confirm({
    message: 'Have you already created your Auth Server App in the Self-Service Tool?',
    initialValue: true,
  });

  if (p.isCancel(hasApp)) {
    p.cancel('Setup cancelled.');
    process.exit(0);
  }

  if (hasApp) return;

  p.note(
    `Create the app first at ${SELF_SERVICE_TOOL_URL}, then rerun this command so your CLIENT_ID and CLIENT_SECRET map cleanly into the generated files.`,
    'Action needed',
  );

  const continueAnyway = await p.confirm({
    message: 'Continue anyway?',
    initialValue: false,
  });

  if (!continueAnyway || p.isCancel(continueAnyway)) {
    p.cancel('Setup cancelled. Create the app first, then rerun install.');
    process.exit(0);
  }
}

export async function collectAuthConfig(
  cwd: string,
): Promise<{ config: AuthConfig; projectInfo: ProjectInfo }> {
  const detected = detectFramework(cwd);
  let framework: Framework;

  if (detected?.confidence === 'certain') {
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
    const suggestion = detected.framework;
    const hint = `Signal: ${detected.signal}`;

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

  await confirmSelfServiceAppSetup();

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

      oidcScopes: ({ results }) => {
        const isOidc = results.appType !== 'api' && results.integration !== 'saml';
        if (!isOidc) return Promise.resolve(undefined);

        return p.multiselect<OidcScope>({
          message: 'Which OIDC scopes did you configure in Self-Service Tool?',
          options: [
            { value: 'openid', label: 'openid', hint: 'Required for OIDC' },
            { value: 'profile', label: 'profile', hint: 'Name/profile attributes' },
            { value: 'email', label: 'email', hint: 'Email claim' },
            { value: 'groups', label: 'groups', hint: 'Group membership claim' },
          ],
          initialValues: DEFAULT_OIDC_SCOPES,
          required: true,
        });
      },

      customizeOidcClaims: ({ results }) => {
        const isOidc = results.appType !== 'api' && results.integration !== 'saml';
        if (!isOidc) return Promise.resolve(undefined);

        return p.confirm({
          message: 'Did you customize claim/attribute names in Self-Service Tool?',
          initialValue: false,
        });
      },

      firstNameClaim: ({ results }) => {
        const shouldAsk = results.customizeOidcClaims && hasScope(results.oidcScopes, 'profile');
        if (!shouldAsk) return Promise.resolve(undefined);
        return p.text({
          message: 'First Name claim key:',
          placeholder: DEFAULT_OIDC_CLAIM_MAPPING.firstNameClaim,
          initialValue: DEFAULT_OIDC_CLAIM_MAPPING.firstNameClaim,
        });
      },

      fullNameClaim: ({ results }) => {
        const shouldAsk = results.customizeOidcClaims && hasScope(results.oidcScopes, 'profile');
        if (!shouldAsk) return Promise.resolve(undefined);
        return p.text({
          message: 'Full Name claim key:',
          placeholder: DEFAULT_OIDC_CLAIM_MAPPING.fullNameClaim,
          initialValue: DEFAULT_OIDC_CLAIM_MAPPING.fullNameClaim,
        });
      },

      lastNameClaim: ({ results }) => {
        const shouldAsk = results.customizeOidcClaims && hasScope(results.oidcScopes, 'profile');
        if (!shouldAsk) return Promise.resolve(undefined);
        return p.text({
          message: 'Last Name claim key:',
          placeholder: DEFAULT_OIDC_CLAIM_MAPPING.lastNameClaim,
          initialValue: DEFAULT_OIDC_CLAIM_MAPPING.lastNameClaim,
        });
      },

      userNameClaim: ({ results }) => {
        const shouldAsk = results.customizeOidcClaims && hasScope(results.oidcScopes, 'profile');
        if (!shouldAsk) return Promise.resolve(undefined);
        return p.text({
          message: 'User Name claim key:',
          placeholder: DEFAULT_OIDC_CLAIM_MAPPING.userNameClaim,
          initialValue: DEFAULT_OIDC_CLAIM_MAPPING.userNameClaim,
        });
      },

      emailClaim: ({ results }) => {
        const shouldAsk = results.customizeOidcClaims && hasScope(results.oidcScopes, 'email');
        if (!shouldAsk) return Promise.resolve(undefined);
        return p.text({
          message: 'Email claim key:',
          placeholder: DEFAULT_OIDC_CLAIM_MAPPING.emailClaim,
          initialValue: DEFAULT_OIDC_CLAIM_MAPPING.emailClaim,
        });
      },

      displayNameClaim: ({ results }) => {
        if (!results.customizeOidcClaims) return Promise.resolve(undefined);
        return p.text({
          message: 'Display Name claim key (optional):',
          placeholder: DEFAULT_OIDC_CLAIM_MAPPING.displayNameClaim,
        });
      },

      memberOfClaim: ({ results }) => {
        if (!results.customizeOidcClaims) return Promise.resolve(undefined);
        return p.text({
          message: 'Member Of claim key (optional):',
          placeholder: DEFAULT_OIDC_CLAIM_MAPPING.memberOfClaim,
        });
      },

      companyClaim: ({ results }) => {
        if (!results.customizeOidcClaims) return Promise.resolve(undefined);
        return p.text({
          message: 'Company claim key (optional):',
          placeholder: DEFAULT_OIDC_CLAIM_MAPPING.companyClaim,
        });
      },

      telephoneNumberClaim: ({ results }) => {
        if (!results.customizeOidcClaims) return Promise.resolve(undefined);
        return p.text({
          message: 'Telephone Number claim key (optional):',
          placeholder: DEFAULT_OIDC_CLAIM_MAPPING.telephoneNumberClaim,
        });
      },

      managerClaim: ({ results }) => {
        if (!results.customizeOidcClaims) return Promise.resolve(undefined);
        return p.text({
          message: 'Manager claim key (optional):',
          placeholder: DEFAULT_OIDC_CLAIM_MAPPING.managerClaim,
        });
      },

      titleClaim: ({ results }) => {
        if (!results.customizeOidcClaims) return Promise.resolve(undefined);
        return p.text({
          message: 'Title claim key (optional):',
          placeholder: DEFAULT_OIDC_CLAIM_MAPPING.titleClaim,
        });
      },

      groupsClaim: ({ results }) => {
        const shouldAsk = results.customizeOidcClaims && hasScope(results.oidcScopes, 'groups');
        if (!shouldAsk) return Promise.resolve(undefined);
        return p.text({
          message: 'Groups claim key:',
          placeholder: DEFAULT_OIDC_CLAIM_MAPPING.groupsClaim,
          initialValue: DEFAULT_OIDC_CLAIM_MAPPING.groupsClaim,
        });
      },

      groupsFilter: ({ results }) => {
        const shouldAsk = results.customizeOidcClaims && hasScope(results.oidcScopes, 'groups');
        if (!shouldAsk) return Promise.resolve(undefined);
        return p.text({
          message: 'Group filter (optional substring match, leave blank for all groups):',
          placeholder: 'engineering',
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
    oidcClaimMapping: ((): OidcClaimMapping | undefined => {
      const isOidc = answers.appType !== 'api' && answers.integration !== 'saml';
      if (!isOidc) return undefined;

      const scopes = normalizeOidcScopes(answers.oidcScopes);
      const useCustomMapping = Boolean(answers.customizeOidcClaims);

      const pick = (
        value: unknown,
        fallback: string,
      ): string => {
        const normalized = String(value ?? '').trim();
        return normalized || fallback;
      };

      const optionalPick = (value: unknown): string | undefined => {
        const normalized = String(value ?? '').trim();
        return normalized || undefined;
      };

      if (!useCustomMapping) {
        return {
          scopes,
          firstNameClaim: DEFAULT_OIDC_CLAIM_MAPPING.firstNameClaim,
          fullNameClaim: DEFAULT_OIDC_CLAIM_MAPPING.fullNameClaim,
          lastNameClaim: DEFAULT_OIDC_CLAIM_MAPPING.lastNameClaim,
          userNameClaim: DEFAULT_OIDC_CLAIM_MAPPING.userNameClaim,
          emailClaim: DEFAULT_OIDC_CLAIM_MAPPING.emailClaim,
          displayNameClaim: DEFAULT_OIDC_CLAIM_MAPPING.displayNameClaim,
          memberOfClaim: DEFAULT_OIDC_CLAIM_MAPPING.memberOfClaim,
          companyClaim: DEFAULT_OIDC_CLAIM_MAPPING.companyClaim,
          telephoneNumberClaim: DEFAULT_OIDC_CLAIM_MAPPING.telephoneNumberClaim,
          managerClaim: DEFAULT_OIDC_CLAIM_MAPPING.managerClaim,
          titleClaim: DEFAULT_OIDC_CLAIM_MAPPING.titleClaim,
          groupsClaim: DEFAULT_OIDC_CLAIM_MAPPING.groupsClaim,
        };
      }

      return {
        scopes,
        firstNameClaim: pick(answers.firstNameClaim, DEFAULT_OIDC_CLAIM_MAPPING.firstNameClaim),
        fullNameClaim: pick(answers.fullNameClaim, DEFAULT_OIDC_CLAIM_MAPPING.fullNameClaim),
        lastNameClaim: pick(answers.lastNameClaim, DEFAULT_OIDC_CLAIM_MAPPING.lastNameClaim),
        userNameClaim: pick(answers.userNameClaim, DEFAULT_OIDC_CLAIM_MAPPING.userNameClaim),
        emailClaim: pick(answers.emailClaim, DEFAULT_OIDC_CLAIM_MAPPING.emailClaim),
        displayNameClaim: optionalPick(answers.displayNameClaim) ?? DEFAULT_OIDC_CLAIM_MAPPING.displayNameClaim,
        memberOfClaim: optionalPick(answers.memberOfClaim) ?? DEFAULT_OIDC_CLAIM_MAPPING.memberOfClaim,
        companyClaim: optionalPick(answers.companyClaim) ?? DEFAULT_OIDC_CLAIM_MAPPING.companyClaim,
        telephoneNumberClaim: optionalPick(answers.telephoneNumberClaim) ?? DEFAULT_OIDC_CLAIM_MAPPING.telephoneNumberClaim,
        managerClaim: optionalPick(answers.managerClaim) ?? DEFAULT_OIDC_CLAIM_MAPPING.managerClaim,
        titleClaim: optionalPick(answers.titleClaim) ?? DEFAULT_OIDC_CLAIM_MAPPING.titleClaim,
        groupsClaim: pick(answers.groupsClaim, DEFAULT_OIDC_CLAIM_MAPPING.groupsClaim),
        groupsFilter: optionalPick(answers.groupsFilter),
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
