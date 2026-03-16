import type { Framework, IntegrationKey } from '../types.js';

// ── Environment variable descriptor ──────────────────────────────────────────

export interface FrameworkEnvVar {
  /** Env var key, e.g. 'CISCO_CLIENT_ID' */
  key: string;
  /** Human-readable description shown in prompts and docs */
  description: string;
  /** Whether the var is required for the auth flow to work */
  required: boolean;
  /** If true, the value is masked in prompts (p.password) and redacted in logs */
  isSecret: boolean;
  /** Placeholder/default value used when credentials are not provided */
  defaultValue?: string;
}

// ── Source directory detection descriptor ─────────────────────────────────────

export interface SrcDirProbe {
  /** Relative path to check for existence (e.g. 'src/routes', 'app'). */
  path: string;
  /** The srcDir value to use if this path exists. */
  result: string;
}

// ── FrameworkConfig — the single integration contract ────────────────────────

export interface FrameworkConfig {
  metadata: {
    /** Human-readable display name, e.g. 'React Router v7' */
    name: string;
    /** Machine identifier — matches the Framework union type */
    framework: Framework;
    /** Which auth library integration to use */
    integration: IntegrationKey;
    /** Link to official framework docs */
    docsUrl: string;
  };

  detection: {
    /** Primary npm package name used for dep-based detection */
    packageName: string;
    /** Config file that triggers 'certain' confidence detection (e.g. 'react-router.config.ts') */
    configFiles?: string[];
  };

  srcDir: {
    /** Ordered list of probes — first match wins */
    probes: SrcDirProbe[];
    /** Fallback srcDir if no probe matches */
    fallback: string;
  };

  environment: {
    /** Whether the framework requires a server-side CLIENT_SECRET (false for SPA/vanilla) */
    requiresServerSecret: boolean;
    /** Complete list of env vars this framework needs */
    envVars: FrameworkEnvVar[];
  };

  ui: {
    /** Label shown in framework selection prompt */
    label: string;
    /** Hint text shown next to the label in selection prompt */
    hint: string;
    /** Message shown after successful scaffold */
    successMessage: string;
    /** Ordered list of next-step instructions shown to the user */
    nextSteps: string[];
  };
}

// ── Common env var definitions (shared by all SSR frameworks) ────────────────

const SSR_ENV_VARS: FrameworkEnvVar[] = [
  {
    key: 'CISCO_CLIENT_ID',
    description: 'OAuth client ID from CCI / myid-sso',
    required: true,
    isSecret: false,
    defaultValue: 'your-client-id',
  },
  {
    key: 'CISCO_CLIENT_SECRET',
    description: 'OAuth client secret from CCI / myid-sso',
    required: true,
    isSecret: true,
    defaultValue: 'your-client-secret',
  },
  {
    key: 'CISCO_DISCOVERY_URL',
    description: 'OIDC discovery endpoint URL',
    required: true,
    isSecret: false,
  },
  {
    key: 'AUTH_SECRET',
    description: 'Random secret for Auth.js session encryption (generate with: openssl rand -base64 32)',
    required: true,
    isSecret: true,
  },
];

const SPA_ENV_VARS: FrameworkEnvVar[] = [
  {
    key: 'CISCO_CLIENT_ID',
    description: 'OAuth client ID from CCI / myid-sso (public client)',
    required: true,
    isSecret: false,
    defaultValue: 'your-client-id',
  },
  {
    key: 'CISCO_DISCOVERY_URL',
    description: 'OIDC discovery endpoint URL',
    required: true,
    isSecret: false,
  },
  // NOTE: No CLIENT_SECRET — SPA uses PKCE (public client)
];

// ── Registry ─────────────────────────────────────────────────────────────────

const FRAMEWORK_CONFIGS: FrameworkConfig[] = [
  // ── SvelteKit ────────────────────────────────────────────────────────────
  {
    metadata: {
      name: 'SvelteKit',
      framework: 'sveltekit',
      integration: 'authjs',
      docsUrl: 'https://kit.svelte.dev',
    },
    detection: {
      packageName: '@sveltejs/kit',
      configFiles: ['svelte.config.js', 'svelte.config.ts', 'svelte.config.mjs'],
    },
    srcDir: {
      probes: [{ path: 'src/routes', result: 'src' }],
      fallback: 'src',
    },
    environment: {
      requiresServerSecret: true,
      envVars: SSR_ENV_VARS,
    },
    ui: {
      label: 'SvelteKit',
      hint: 'SSR — uses Auth.js + OIDC confidential client',
      successMessage: 'SvelteKit auth files written successfully.',
      nextSteps: [
        'cp .env.example .env.local',
        '# Fill in CISCO_CLIENT_ID, CISCO_CLIENT_SECRET, and AUTH_SECRET in .env.local',
        '# Generate AUTH_SECRET: openssl rand -base64 32',
      ],
    },
  },

  // ── Next.js ──────────────────────────────────────────────────────────────
  {
    metadata: {
      name: 'Next.js',
      framework: 'nextjs',
      integration: 'authjs',
      docsUrl: 'https://nextjs.org',
    },
    detection: {
      packageName: 'next',
      configFiles: ['next.config.js', 'next.config.ts', 'next.config.mjs'],
    },
    srcDir: {
      probes: [
        { path: 'src/app', result: 'src' },
        { path: 'src/pages', result: 'src' },
      ],
      fallback: 'src',
    },
    environment: {
      requiresServerSecret: true,
      envVars: SSR_ENV_VARS,
    },
    ui: {
      label: 'Next.js',
      hint: 'SSR — uses Auth.js + OIDC confidential client',
      successMessage: 'Next.js auth files written successfully.',
      nextSteps: [
        '# .env.local has been written with your OIDC credentials',
        '# Generate AUTH_SECRET and add it to .env.local:',
        '#   openssl rand -base64 32',
        '# Install dependencies: bun install',
        '# Run the dev server:   bun run dev',
      ],
    },
  },

  // ── React Router v7 ─────────────────────────────────────────────────────
  {
    metadata: {
      name: 'React Router v7',
      framework: 'react-router',
      integration: 'authjs',
      docsUrl: 'https://reactrouter.com',
    },
    detection: {
      packageName: 'react-router',
      configFiles: ['react-router.config.ts', 'react-router.config.js'],
    },
    srcDir: {
      probes: [{ path: 'app', result: 'app' }],
      fallback: 'src',
    },
    environment: {
      requiresServerSecret: true,
      envVars: SSR_ENV_VARS,
    },
    ui: {
      label: 'React Router v7',
      hint: 'SSR framework mode — uses Auth.js',
      successMessage: 'React Router v7 auth files written successfully.',
      nextSteps: [
        'cp .env.example .env.local',
        '# Fill in CISCO_CLIENT_ID, CISCO_CLIENT_SECRET, and AUTH_SECRET in .env.local',
        '# Generate AUTH_SECRET: openssl rand -base64 32',
      ],
    },
  },

  // ── TanStack Start ──────────────────────────────────────────────────────
  {
    metadata: {
      name: 'TanStack Start',
      framework: 'tanstack',
      integration: 'authjs',
      docsUrl: 'https://tanstack.com/start',
    },
    detection: {
      packageName: '@tanstack/start',
      configFiles: ['app.config.ts', 'app.config.js'],
    },
    srcDir: {
      probes: [{ path: 'app', result: 'app' }],
      fallback: 'src',
    },
    environment: {
      requiresServerSecret: true,
      envVars: SSR_ENV_VARS,
    },
    ui: {
      label: 'TanStack Start',
      hint: 'SSR — uses Auth.js + OIDC confidential client',
      successMessage: 'TanStack Start auth files written successfully.',
      nextSteps: [
        'cp .env.example .env.local',
        '# Fill in CISCO_CLIENT_ID, CISCO_CLIENT_SECRET, and AUTH_SECRET in .env.local',
        '# Generate AUTH_SECRET: openssl rand -base64 32',
      ],
    },
  },

  // ── React SPA ───────────────────────────────────────────────────────────
  {
    metadata: {
      name: 'React SPA',
      framework: 'react-spa',
      integration: 'oidc-client-ts',
      docsUrl: 'https://react.dev',
    },
    detection: {
      packageName: 'react',
      // No unique config file — detected by presence of react without a meta-framework
    },
    srcDir: {
      probes: [{ path: 'src', result: 'src' }],
      fallback: '',
    },
    environment: {
      requiresServerSecret: false,
      envVars: SPA_ENV_VARS,
    },
    ui: {
      label: 'React SPA',
      hint: 'Client-side PKCE — uses oidc-client-ts, no secrets',
      successMessage: 'React SPA auth files written successfully.',
      nextSteps: [
        'cp .env.example .env.local',
        '# Fill in CISCO_CLIENT_ID and CISCO_DISCOVERY_URL in .env.local',
        '# No CLIENT_SECRET needed — SPA uses PKCE (public client)',
      ],
    },
  },

  // ── Vanilla JS / TypeScript ─────────────────────────────────────────────
  {
    metadata: {
      name: 'Vanilla JS / TypeScript',
      framework: 'vanilla',
      integration: 'oidc-client-ts',
      docsUrl: 'https://developer.mozilla.org',
    },
    detection: {
      packageName: 'typescript',
      // No unique config file — detected as fallback
    },
    srcDir: {
      probes: [{ path: 'src', result: 'src' }],
      fallback: '',
    },
    environment: {
      requiresServerSecret: false,
      envVars: SPA_ENV_VARS,
    },
    ui: {
      label: 'Vanilla JS / TypeScript',
      hint: 'Client-side PKCE — uses oidc-client-ts',
      successMessage: 'Vanilla JS auth files written successfully.',
      nextSteps: [
        'cp .env.example .env.local',
        '# Fill in CISCO_CLIENT_ID and CISCO_DISCOVERY_URL in .env.local',
        '# No CLIENT_SECRET needed — SPA uses PKCE (public client)',
      ],
    },
  },
];

// ── Public API ───────────────────────────────────────────────────────────────

const _registry = new Map<Framework, FrameworkConfig>();
for (const config of FRAMEWORK_CONFIGS) {
  _registry.set(config.metadata.framework, config);
}

/**
 * Returns the full framework config registry.
 * Every supported framework has exactly one entry.
 */
export function loadFrameworkConfigs(): Map<Framework, FrameworkConfig> {
  return _registry;
}

/**
 * Returns the config for a specific framework.
 * Throws if the framework is not registered (should never happen at runtime).
 */
export function getFrameworkConfig(framework: Framework): FrameworkConfig {
  const config = _registry.get(framework);
  if (!config) {
    throw new Error(`No FrameworkConfig registered for framework: ${framework}`);
  }
  return config;
}

/**
 * Returns framework selection options formatted for @clack/prompts select().
 */
export function getFrameworkSelectOptions(): Array<{ value: Framework; label: string; hint: string }> {
  return FRAMEWORK_CONFIGS.map((c) => ({
    value: c.metadata.framework,
    label: c.ui.label,
    hint: c.ui.hint,
  }));
}
