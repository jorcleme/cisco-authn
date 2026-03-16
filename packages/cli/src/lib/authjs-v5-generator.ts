// Auth.js v5 Template Generator for Next.js App Router
// Handles provider configuration, environment variables, and file generation

import { randomBytes } from 'node:crypto'
import type { TemplateVars } from '../types.js'

export type AuthProvider = 'github' | 'google' | 'credentials'

export interface AuthJSV5Config {
  providers: AuthProvider[]
  projectName: string
  nextjsVersion: string // e.g., "14.0.0", "16.0.0"
  includeExamples?: boolean
}

export interface AuthJSV5Templates {
  authTs: string
  routeTs: string
  proxyTs: string
  middlewareTs: string
  typesFile: string
  envTemplate: string
  authUtils: string
  signInPage: string
}

/**
 * Generate GitHub provider import and configuration
 */
export function generateGitHubProvider(): string {
  return `GitHub({
    clientId: process.env.AUTH_GITHUB_ID,
    clientSecret: process.env.AUTH_GITHUB_SECRET,
    allowDangerousEmailAccountLinking: false,
  })`
}

/**
 * Generate Google provider import and configuration
 */
export function generateGoogleProvider(): string {
  return `Google({
    clientId: process.env.AUTH_GOOGLE_ID,
    clientSecret: process.env.AUTH_GOOGLE_SECRET,
    allowDangerousEmailAccountLinking: false,
    authorization: {
      params: {
        access_type: "offline",
        prompt: "consent",
      },
    },
  })`
}

/**
 * Generate Credentials provider import and configuration
 */
export function generateCredentialsProvider(): string {
  return `Credentials({
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    authorize: async (credentials) => {
      // TODO: Implement real user lookup
      if (credentials?.email === "demo@example.com" && credentials?.password === "password123") {
        return {
          id: "1",
          email: credentials.email,
          name: "Demo User",
        }
      }
      return null
    },
  })`
}

/**
 * Build provider imports based on selected providers
 */
export function buildProviderImports(providers: AuthProvider[]): string {
  const imports: string[] = []

  if (providers.includes('github')) {
    imports.push('import GitHub from "next-auth/providers/github"')
  }
  if (providers.includes('google')) {
    imports.push('import Google from "next-auth/providers/google"')
  }
  if (providers.includes('credentials')) {
    imports.push('import Credentials from "next-auth/providers/credentials"')
  }

  return imports.join('\n')
}

/**
 * Build provider configuration array
 */
export function buildProviderConfiguration(providers: AuthProvider[]): string {
  const configs: string[] = []

  if (providers.includes('github')) {
    configs.push(generateGitHubProvider())
  }
  if (providers.includes('google')) {
    configs.push(generateGoogleProvider())
  }
  if (providers.includes('credentials')) {
    configs.push(generateCredentialsProvider())
  }

  return configs.join(',\n    ')
}

/**
 * Generate provider-specific environment variable lines (without headers)
 */
export function buildProviderEnvVars(providers: AuthProvider[]): string {
  const lines: string[] = []

  if (providers.includes('github')) {
    lines.push(
      '# GitHub OAuth Configuration',
      '# Create an OAuth App at: https://github.com/settings/developers',
      '# Authorization callback URL: https://yourdomain.com/api/auth/callback/github',
      'AUTH_GITHUB_ID=',
      'AUTH_GITHUB_SECRET=',
      ''
    )
  }

  if (providers.includes('google')) {
    lines.push(
      '# Google OAuth Configuration',
      '# Create OAuth credentials at: https://console.cloud.google.com/',
      '# Authorized redirect URI: https://yourdomain.com/api/auth/callback/google',
      'AUTH_GOOGLE_ID=',
      'AUTH_GOOGLE_SECRET=',
      ''
    )
  }

  if (providers.includes('credentials')) {
    lines.push(
      '# Credentials Provider',
      '# For production: Use bcryptjs to hash passwords',
      '# npm install bcryptjs',
      ''
    )
  }

  return lines.join('\n')
}

/**
 * Generate AUTH_SECRET value (32-byte random hex string)
 */
export function generateAuthSecret(): string {
  return randomBytes(32).toString('hex')
}

/**
 * Determine which middleware file to use based on Next.js version
 */
export function shouldUseProxy(nextjsVersion: string): boolean {
  const [major] = nextjsVersion.split('.').map(Number)
  return major >= 16
}

/**
 * Generate sign-in page buttons based on selected providers
 */
export function buildSignInButtons(providers: AuthProvider[]): string {
  const buttons: string[] = []

  if (providers.includes('github')) {
    buttons.push(`<SignInButton provider="github" label="Continue with GitHub" />`)
  }
  if (providers.includes('google')) {
    buttons.push(`<SignInButton provider="google" label="Continue with Google" />`)
  }
  if (providers.includes('credentials')) {
    buttons.push(`<SignInForm />`)
  }

  return buttons.map(btn => `          ${btn}`).join('\n')
}

/**
 * Generate complete template variables for substitution
 */
export function buildAuthJSV5TemplateVars(
  config: AuthJSV5Config
): Record<string, string> {
  return {
    PROJECT_NAME: config.projectName,
    PROVIDER_IMPORTS: buildProviderImports(config.providers),
    PROVIDER_CONFIGURATION: buildProviderConfiguration(config.providers),
    PROVIDER_ENV_VARS: buildProviderEnvVars(config.providers),
    AUTH_SECRET: generateAuthSecret(),
    SIGNIN_BUTTONS: buildSignInButtons(config.providers),
    NEXTJS_VERSION: config.nextjsVersion,
  }
}

/**
 * Validate configuration
 */
export function validateAuthJSV5Config(config: AuthJSV5Config): void {
  if (!config.providers || config.providers.length === 0) {
    throw new Error('At least one provider must be selected')
  }

  if (!config.projectName || config.projectName.trim() === '') {
    throw new Error('Project name is required')
  }

  if (!config.nextjsVersion) {
    throw new Error('Next.js version is required')
  }

  // Validate Next.js version format
  if (!/^\d+\.\d+\.\d+/.test(config.nextjsVersion)) {
    throw new Error(`Invalid Next.js version format: ${config.nextjsVersion}`)
  }
}
