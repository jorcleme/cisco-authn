// Auth.js v5 CLI Command
// Handles Next.js project scaffolding with Auth.js v5

import { cpSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as process from 'node:process'
import { intro, outro, confirm, multiselect, text, select } from '@clack/prompts'
import picocolors from 'picocolors'
import {
  AuthProvider,
  AuthJSV5Config,
  buildAuthJSV5TemplateVars,
  validateAuthJSV5Config,
  shouldUseProxy,
} from '../lib/authjs-v5-generator.js'

const TEMPLATES_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'templates'
)

interface AuthJSV5Options {
  cwd?: string
  interactive?: boolean
  providers?: AuthProvider[]
  nextjsVersion?: string
}

/**
 * Detect Next.js version from package.json
 */
function detectNextJSVersion(projectDir: string): string | null {
  try {
    const packageJsonPath = join(projectDir, 'package.json')
    if (!existsSync(packageJsonPath)) return null

    const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'))
    const version =
      packageJson.dependencies?.next || packageJson.devDependencies?.next

    if (typeof version === 'string') {
      // Extract version number (e.g., "^14.0.0" -> "14.0.0")
      const match = version.match(/(\d+\.\d+\.\d+)/)
      return match ? match[1] : version
    }

    return null
  } catch {
    return null
  }
}

/**
 * Copy template file with variable substitution
 */
function copyTemplateWithSubstitution(
  sourcePath: string,
  destPath: string,
  vars: Record<string, string>
): void {
  let content = readFileSync(sourcePath, 'utf8')

  // Replace all {{VAR}} patterns
  for (const [key, value] of Object.entries(vars)) {
    const pattern = new RegExp(`\\{\\{${key}\\}\\}`, 'g')
    content = content.replace(pattern, value)
  }

  // Ensure destination directory exists
  mkdirSync(dirname(destPath), { recursive: true })

  writeFileSync(destPath, content, 'utf8')
}

/**
 * Main Auth.js v5 setup command
 */
export async function setupAuthJSV5(
  options: AuthJSV5Options = {}
): Promise<void> {
  const projectDir = options.cwd || process.cwd()

  intro(picocolors.cyan('🔐 Auth.js v5 + Next.js Setup'))

  // Detect Next.js version
  const detectedVersion = detectNextJSVersion(projectDir)
  let nextjsVersion = options.nextjsVersion || detectedVersion

  if (!nextjsVersion && options.interactive !== false) {
    const version = await text({
      message: 'Enter your Next.js version (e.g., 14.0.0):',
      placeholder: '14.0.0',
      validate: (val) => {
        if (!/^\d+\.\d+\.\d+/.test(val)) return 'Invalid version format'
        return undefined
      },
    })

    if (typeof version === 'symbol') {
      outro(picocolors.red('✖ Cancelled'))
      process.exit(1)
    }

    nextjsVersion = version
  }

  if (!nextjsVersion) {
    throw new Error(
      'Could not detect Next.js version. Please specify with --nextjs-version'
    )
  }

  // Select providers
  let providers = options.providers

  if (!providers && options.interactive !== false) {
    const selected = await multiselect({
      message: 'Select authentication providers:',
      options: [
        { value: 'github', label: 'GitHub OAuth' },
        { value: 'google', label: 'Google OAuth' },
        { value: 'credentials', label: 'Credentials (Email/Password)' },
      ],
      required: true,
    })

    if (typeof selected === 'symbol') {
      outro(picocolors.red('✖ Cancelled'))
      process.exit(1)
    }

    providers = selected as AuthProvider[]
  }

  if (!providers || providers.length === 0) {
    throw new Error('At least one provider must be selected')
  }

  // Create configuration
  const config: AuthJSV5Config = {
    providers: providers as AuthProvider[],
    projectName: projectDir.split('/').pop() || 'nextjs-app',
    nextjsVersion,
    includeExamples: true,
  }

  // Validate configuration
  validateAuthJSV5Config(config)

  // Build template variables
  const templateVars = buildAuthJSV5TemplateVars(config)

  // Determine middleware type
  const useProxy = shouldUseProxy(nextjsVersion)

  // Copy templates
  console.log(`${picocolors.dim('→')} Setting up Auth.js v5...`)

  const srcDir = join(TEMPLATES_DIR, 'integrations', 'authjs-v5', 'nextjs', 'src')
  const destDir = join(projectDir, 'src')

  // Ensure src directory exists
  mkdirSync(destDir, { recursive: true })

  // Copy auth.ts
  const authTsTemplate = join(srcDir, 'auth.ts')
  const authTsDest = join(projectDir, 'auth.ts')
  copyTemplateWithSubstitution(authTsTemplate, authTsDest, templateVars)
  console.log(`${picocolors.green('✔')} Generated ${picocolors.cyan('auth.ts')}`)

  // Copy route handler
  const routeTemplate = join(
    srcDir,
    'app',
    'api',
    'auth',
    '[...nextauth]',
    'route.ts'
  )
  const routeDest = join(
    projectDir,
    'src',
    'app',
    'api',
    'auth',
    '[...nextauth]',
    'route.ts'
  )
  if (existsSync(routeTemplate)) {
    copyTemplateWithSubstitution(routeTemplate, routeDest, templateVars)
    console.log(
      `${picocolors.green('✔')} Generated ${picocolors.cyan('src/app/api/auth/[...nextauth]/route.ts')}`
    )
  }

  // Copy middleware or proxy
  if (useProxy) {
    const proxyTemplate = join(srcDir, 'proxy.ts')
    const proxyDest = join(projectDir, 'proxy.ts')
    if (existsSync(proxyTemplate)) {
      copyTemplateWithSubstitution(proxyTemplate, proxyDest, templateVars)
      console.log(`${picocolors.green('✔')} Generated ${picocolors.cyan('proxy.ts')}`)
    }
  } else {
    const middlewareTemplate = join(srcDir, 'middleware.ts')
    const middlewareDest = join(projectDir, 'middleware.ts')
    if (existsSync(middlewareTemplate)) {
      copyTemplateWithSubstitution(middlewareTemplate, middlewareDest, templateVars)
      console.log(
        `${picocolors.green('✔')} Generated ${picocolors.cyan('middleware.ts')}`
      )
    }
  }

  // Copy types
  const typesTemplate = join(srcDir, 'types', 'next-auth.d.ts')
  const typesDest = join(projectDir, 'src', 'types', 'next-auth.d.ts')
  if (existsSync(typesTemplate)) {
    copyTemplateWithSubstitution(typesTemplate, typesDest, templateVars)
    console.log(
      `${picocolors.green('✔')} Generated ${picocolors.cyan('src/types/next-auth.d.ts')}`
    )
  }

  // Copy lib utilities
  const libTemplate = join(srcDir, 'lib', 'auth-utils.ts')
  const libDest = join(projectDir, 'src', 'lib', 'auth-utils.ts')
  if (existsSync(libTemplate)) {
    copyTemplateWithSubstitution(libTemplate, libDest, templateVars)
    console.log(
      `${picocolors.green('✔')} Generated ${picocolors.cyan('src/lib/auth-utils.ts')}`
    )
  }

  // Copy .env.local template
  const envTemplate = join(TEMPLATES_DIR, 'integrations', 'authjs-v5', 'nextjs', '.env.local.template')
  const envDest = join(projectDir, '.env.local')
  if (existsSync(envTemplate) && !existsSync(envDest)) {
    copyTemplateWithSubstitution(envTemplate, envDest, templateVars)
    console.log(`${picocolors.green('✔')} Generated ${picocolors.cyan('.env.local')}`)
  }

  // Copy example components
  const componentTemplate = join(srcDir, 'components', 'sign-in-button.tsx')
  const componentDest = join(projectDir, 'src', 'components', 'sign-in-button.tsx')
  if (existsSync(componentTemplate)) {
    copyTemplateWithSubstitution(componentTemplate, componentDest, templateVars)
    console.log(
      `${picocolors.green('✔')} Generated ${picocolors.cyan('src/components/sign-in-button.tsx')}`
    )
  }

  // Copy example dashboard
  const dashboardTemplate = join(srcDir, 'app', 'dashboard', 'page.tsx')
  const dashboardDest = join(projectDir, 'src', 'app', 'dashboard', 'page.tsx')
  if (existsSync(dashboardTemplate)) {
    copyTemplateWithSubstitution(dashboardTemplate, dashboardDest, templateVars)
    console.log(
      `${picocolors.green('✔')} Generated ${picocolors.cyan('src/app/dashboard/page.tsx')}`
    )
  }

  // Copy sign-in page
  const signinTemplate = join(srcDir, 'app', 'auth', 'signin', 'page.tsx')
  const signinDest = join(projectDir, 'src', 'app', 'auth', 'signin', 'page.tsx')
  if (existsSync(signinTemplate)) {
    copyTemplateWithSubstitution(signinTemplate, signinDest, templateVars)
    console.log(
      `${picocolors.green('✔')} Generated ${picocolors.cyan('src/app/auth/signin/page.tsx')}`
    )
  }

  // Summary
  console.log('')
  console.log(picocolors.green('✔ Setup complete!'))
  console.log('')
  console.log(picocolors.dim('Next steps:'))
  console.log(`  1. Install dependencies: ${picocolors.cyan('npm install next-auth@beta')}`)
  console.log(`  2. Fill in your environment variables in ${picocolors.cyan('.env.local')}`)
  console.log(
    `  3. Configure your OAuth providers (GitHub, Google, etc.)`
  )
  console.log(`  4. Update ${picocolors.cyan('src/types/next-auth.d.ts')} with custom session properties`)
  console.log(`  5. Run your app: ${picocolors.cyan('npm run dev')}`)
  console.log('')
  console.log(
    picocolors.dim('📚 Documentation: https://authjs.dev/getting-started/installation?framework=next.js')
  )

  outro(picocolors.green('🚀 Happy authenticating!'))
}

// Export for CLI integration
export default setupAuthJSV5
