# Auth.js v5 CLI Implementation Guide

**Date**: March 16, 2026  
**Status**: Implementation Complete  
**Framework**: Next.js App Router (14.0+)  
**Auth Provider**: Auth.js v5 (next-auth@beta)

---

## Overview

This document describes the Auth.js v5 integration implementation for the `create-cisco-authn` CLI. The implementation provides a complete, production-ready scaffolding system for Next.js applications using Auth.js v5.

### Key Features

- ✅ **Auth.js v5 Configuration** (`auth.ts` root config with unified `auth()` function)
- ✅ **Next.js Version Detection** (auto-selects `proxy.ts` for v16+, `middleware.ts` for v14-15)
- ✅ **Multiple Providers** (GitHub OAuth, Google OAuth, Credentials)
- ✅ **Environment Variable Management** (auto-generation with provider-specific templates)
- ✅ **JWT Session Strategy** (default, stateless, edge-compatible)
- ✅ **TypeScript Augmentation** (types for custom session properties)
- ✅ **Helper Utilities** (auth-utils.ts with server-side session access patterns)
- ✅ **Example Components** (dashboard, sign-in page, OAuth buttons)
- ✅ **Route Protection** (middleware patterns and server component guards)

---

## Architecture

### Directory Structure

```
CLI Package: packages/cli/
├── src/
│   ├── lib/
│   │   └── authjs-v5-generator.ts          # Core generator logic
│   ├── commands/
│   │   └── authjs-v5.ts                    # CLI command handler
│   └── ...existing files
├── templates/
│   └── integrations/
│       └── authjs-v5/
│           ├── nextjs/
│           │   ├── src/
│           │   │   ├── auth.ts              # Central config (root)
│           │   │   ├── proxy.ts             # Session keepalive (Next.js 16+)
│           │   │   ├── middleware.ts        # Session keepalive (Next.js <16)
│           │   │   ├── app/
│           │   │   │   ├── api/auth/[...nextauth]/route.ts
│           │   │   │   ├── auth/signin/page.tsx
│           │   │   │   └── dashboard/page.tsx
│           │   │   ├── lib/
│           │   │   │   └── auth-utils.ts    # Helper functions
│           │   │   ├── types/
│           │   │   │   └── next-auth.d.ts   # TypeScript augmentation
│           │   │   └── components/
│           │   │       └── sign-in-button.tsx
│           │   └── .env.local.template      # Environment template
│           └── providers/
│               ├── github.ts
│               ├── google.ts
│               └── credentials.ts
```

---

## Core Modules

### 1. authjs-v5-generator.ts

**Location**: `packages/cli/src/lib/authjs-v5-generator.ts`

**Purpose**: Core template generation logic for Auth.js v5 configuration.

**Key Functions**:

- `buildProviderImports(providers)`: Generates import statements for selected providers
- `buildProviderConfiguration(providers)`: Generates provider configuration objects
- `buildProviderEnvVars(providers)`: Generates provider-specific environment variable templates
- `buildAuthJSV5TemplateVars(config)`: Builds all template substitution variables
- `shouldUseProxy(nextjsVersion)`: Determines if `proxy.ts` (v16+) or `middleware.ts` (<v16) should be used
- `generateAuthSecret()`: Creates a cryptographically secure AUTH_SECRET value
- `validateAuthJSV5Config(config)`: Validates configuration before generation

**Usage Example**:

```typescript
import { buildAuthJSV5TemplateVars } from './lib/authjs-v5-generator.js'

const config = {
  providers: ['github', 'google'],
  projectName: 'my-app',
  nextjsVersion: '14.2.0',
  includeExamples: true,
}

const vars = buildAuthJSV5TemplateVars(config)
// vars.PROVIDER_IMPORTS contains import statements
// vars.PROVIDER_CONFIGURATION contains provider configs
// vars.PROVIDER_ENV_VARS contains env variable template
```

### 2. authjs-v5.ts (CLI Command)

**Location**: `packages/cli/src/commands/authjs-v5.ts`

**Purpose**: Interactive CLI command for scaffolding Auth.js v5 projects.

**Features**:

- Detects Next.js version from `package.json`
- Interactive provider selection (GitHub, Google, Credentials)
- File generation with variable substitution
- Template copying with directory creation
- User-friendly console output

**Integration Points**:

```typescript
import setupAuthJSV5 from '@/commands/authjs-v5'

// Interactive mode
await setupAuthJSV5({
  cwd: process.cwd(),
  interactive: true,
})

// Programmatic mode (for CI/CD)
await setupAuthJSV5({
  cwd: '/path/to/project',
  interactive: false,
  providers: ['github', 'google'],
  nextjsVersion: '14.2.0',
})
```

---

## Template System

### Template Files

#### 1. auth.ts (Central Configuration)

**Location**: `templates/integrations/authjs-v5/nextjs/src/auth.ts`

**Purpose**: Root-level Auth.js v5 configuration

**Template Variables**:
- `{{PROVIDER_IMPORTS}}`: Provider import statements
- `{{PROVIDER_CONFIGURATION}}`: Provider configuration objects
- `{{PROJECT_NAME}}`: Project name for comments

**Generated Output Example**:

```typescript
import NextAuth from "next-auth"
import GitHub from "next-auth/providers/github"
import Google from "next-auth/providers/google"

export const { auth, handlers, signIn, signOut } = NextAuth({
  providers: [
    GitHub({ /* config */ }),
    Google({ /* config */ }),
  ],
  session: { strategy: "jwt" },
  callbacks: {
    // ... (jwt, session, authorized, redirect)
  },
})
```

#### 2. Route Handler

**Location**: `templates/integrations/authjs-v5/nextjs/src/app/api/auth/[...nextauth]/route.ts`

**Purpose**: Auth.js v5 route handler (unchanged across providers)

**Template Variables**: None

**Generated Output**:

```typescript
import { handlers } from "@/auth"
export const { GET, POST } = handlers
```

#### 3. Middleware/Proxy

**Middleware.ts** (Next.js 14-15):

```typescript
import { auth } from "@/auth"

export const middleware = auth(function middleware(req) {
  return NextResponse.next()
})

export const config = {
  matcher: ["/((?!_next/static|...).*)", ]
}
```

**Proxy.ts** (Next.js 16+):

```typescript
export { auth as proxy }

export const config = {
  matcher: ["/((?!_next/static|...).*)", ]
}
```

#### 4. Environment Variables

**Location**: `templates/integrations/authjs-v5/nextjs/.env.local.template`

**Template Variables**:
- `{{AUTH_SECRET}}`: Generated 32-byte hex string
- `{{PROVIDER_ENV_VARS}}`: Provider-specific env variables

**Generated Output Example**:

```env
AUTH_SECRET=abc123def456...

# GitHub OAuth
AUTH_GITHUB_ID=
AUTH_GITHUB_SECRET=

# Google OAuth
AUTH_GOOGLE_ID=
AUTH_GOOGLE_SECRET=
```

#### 5. Types Augmentation

**Location**: `templates/integrations/authjs-v5/nextjs/src/types/next-auth.d.ts`

**Purpose**: TypeScript module augmentation for custom session properties

**Template Variables**: None

**Generated Output**:

```typescript
declare module "next-auth" {
  interface Session {
    user?: {
      id: string
    } & DefaultSession["user"]
  }
  interface User extends DefaultUser {}
}

declare module "@auth/core/jwt" {
  interface JWT {}
}
```

#### 6. Helper Utilities

**Location**: `templates/integrations/authjs-v5/nextjs/src/lib/auth-utils.ts`

**Functions**:
- `requireAuth()`: Require auth, redirect to signin if not
- `getCurrentSession()`: Get session nullable
- `requireRole(allowedRoles)`: Require specific role
- `getUserId()`: Get user ID safely
- `isAuthenticated()`: Check if user is authenticated

#### 7. Example Components

**Sign-In Button Component**:

```typescript
export function SignInButton({ provider, label }: Props) {
  return (
    <form
      action={async () => {
        "use server"
        await signIn(provider, { redirectTo: "/dashboard" })
      }}
    >
      <button type="submit">
        {label}
      </button>
    </form>
  )
}
```

**Dashboard Page**:

```typescript
export default async function DashboardPage() {
  const session = await requireAuth()
  return (
    <div>
      <h1>Welcome, {session.user?.email}</h1>
      <pre>{JSON.stringify(session, null, 2)}</pre>
    </div>
  )
}
```

---

## Provider Configurations

### GitHub OAuth

**Environment Variables**:

```env
AUTH_GITHUB_ID=your_client_id
AUTH_GITHUB_SECRET=your_client_secret
```

**Setup Steps**:

1. Go to https://github.com/settings/developers
2. Create OAuth App
3. Set callback URL: `https://yourdomain.com/api/auth/callback/github`
4. Copy Client ID and Secret to `.env.local`

**Configuration**:

```typescript
GitHub({
  clientId: process.env.AUTH_GITHUB_ID,
  clientSecret: process.env.AUTH_GITHUB_SECRET,
  allowDangerousEmailAccountLinking: false,
})
```

### Google OAuth

**Environment Variables**:

```env
AUTH_GOOGLE_ID=your_client_id
AUTH_GOOGLE_SECRET=your_client_secret
```

**Setup Steps**:

1. Go to https://console.cloud.google.com/
2. Create OAuth credentials (Web Application)
3. Add redirect URI: `https://yourdomain.com/api/auth/callback/google`
4. Copy Client ID and Secret to `.env.local`

**Configuration**:

```typescript
Google({
  clientId: process.env.AUTH_GOOGLE_ID,
  clientSecret: process.env.AUTH_GOOGLE_SECRET,
  authorization: {
    params: {
      access_type: "offline",      // Get refresh token
      prompt: "consent",            // Force consent screen
    },
  },
})
```

**Important**: Google only issues refresh token on first sign-in. Must use `access_type: "offline"` and `prompt: "consent"`.

### Credentials Provider

**Setup**:

1. Create user database (or use in-memory for demo)
2. Use bcryptjs for password hashing in production
3. Implement `authorize()` function with user lookup

**Configuration**:

```typescript
Credentials({
  credentials: {
    email: { label: "Email", type: "email" },
    password: { label: "Password", type: "password" },
  },
  authorize: async (credentials) => {
    // TODO: Replace with real database query
    if (credentials?.email === "demo@example.com" && 
        credentials?.password === "password123") {
      return {
        id: "1",
        email: credentials.email,
        name: "Demo User",
      }
    }
    return null
  },
})
```

---

## Next.js Version Detection

The CLI automatically detects the Next.js version from `package.json` and selects the appropriate middleware strategy:

| Next.js Version | File | Export |
|---|---|---|
| 14.0 - 15.x | `middleware.ts` | `export const middleware = auth(...)` |
| 16.0+ | `proxy.ts` | `export { auth as proxy }` |

**Detection Logic**:

```typescript
function shouldUseProxy(nextjsVersion: string): boolean {
  const [major] = nextjsVersion.split('.').map(Number)
  return major >= 16
}
```

---

## Session Access Patterns

### Server Components (Recommended)

```typescript
import { requireAuth } from '@/lib/auth-utils'

export default async function Page() {
  const session = await requireAuth() // Redirects if not authenticated
  
  return <div>Welcome, {session.user?.email}</div>
}
```

### Route Handlers

```typescript
import { auth } from '@/auth'
import { NextResponse } from 'next/server'

export const GET = auth(function GET(req) {
  if (req.auth) {
    return NextResponse.json({ data: 'protected' })
  }
  return NextResponse.json({}, { status: 401 })
})
```

### Server Actions

```typescript
'use server'

import { auth } from '@/auth'

export async function updateProfile(name: string) {
  const session = await auth()
  if (!session?.user) throw new Error('Not authenticated')
  
  // Update profile
}
```

### Client Components (With SessionProvider)

Only if using `useSession()` hook:

```tsx
import { useSession } from 'next-auth/react'

export function ClientComponent() {
  const { data: session, status } = useSession()
  
  if (status === 'loading') return <div>Loading...</div>
  if (status === 'unauthenticated') return <div>Not signed in</div>
  
  return <div>Welcome, {session?.user?.email}</div>
}
```

---

## Installation & Usage

### Prerequisites

- Next.js 14.0+
- Node.js 18+
- Bun (recommended) or npm/pnpm/yarn

### Installation

```bash
# Install Auth.js v5
npm install next-auth@beta

# Install optional dependencies (if using Credentials provider)
npm install bcryptjs
npm install -D @types/bcryptjs
```

### Configuration Steps

1. **Fill Environment Variables**:

```bash
# Edit .env.local with your credentials
AUTH_SECRET=your-generated-secret
AUTH_GITHUB_ID=your-github-client-id
AUTH_GITHUB_SECRET=your-github-client-secret
AUTH_GOOGLE_ID=your-google-client-id
AUTH_GOOGLE_SECRET=your-google-client-secret
```

2. **Update TypeScript Types** (Optional):

Edit `src/types/next-auth.d.ts` to add custom session properties:

```typescript
declare module "next-auth" {
  interface Session {
    user?: {
      role?: string  // Add custom properties
    } & DefaultSession["user"]
  }
}
```

3. **Create Sign-In Page**:

The CLI generates `src/app/auth/signin/page.tsx` with OAuth buttons.

4. **Protect Routes**:

Use `requireAuth()` in server components or `middleware` for route-level protection.

5. **Run Development Server**:

```bash
npm run dev
```

---

## Breaking Changes from v4 → v5

When migrating from Auth.js v4 to v5:

| Change | v4 | v5 |
|---|---|---|
| Main function | `NextAuth(authOptions)` | `NextAuth(config)` |
| Config type | `NextAuthOptions` | `NextAuthConfig` |
| Root config location | Passed to route handler | Root `auth.ts` file |
| Session access | `getServerSession(authOptions)` | `auth()` |
| Middleware | `withAuth()` function | `auth()` wrapper or `proxy.ts` |
| Env var prefix | `NEXTAUTH_*` | `AUTH_*` |
| Default strategy | Database | JWT |
| Adapter imports | `next-auth/*-adapter` | `@auth/*-adapter` |
| Cookie prefix | `next-auth.` | `authjs.` |

---

## Testing

### Unit Tests (Generator Logic)

```bash
bun test packages/cli/src/lib/authjs-v5-generator.test.ts
```

### Integration Tests

See `/tmp/test-integration.ts` for full scaffold generation test.

### Manual Testing

```bash
# Create a test Next.js app
bun create next-app test-app
cd test-app

# Run CLI scaffolding
bun run create-cisco-authn --authjs-v5

# Or programmatically
bun run setup-authjs-v5.ts
```

---

## Known Issues & Workarounds

### Issue: Refresh Token Not Issued by Google

**Cause**: Google only issues refresh tokens on first sign-in or when `access_type: "offline"` is specified.

**Solution**: Ensure Google provider has:

```typescript
authorization: {
  params: {
    access_type: "offline",
    prompt: "consent",  // Force re-consent to get new token
  },
}
```

### Issue: Session Not Persisting Across Requests

**Cause**: Missing middleware/proxy file for session keepalive.

**Solution**: Ensure `proxy.ts` (v16+) or `middleware.ts` (<v16) is in project root.

### Issue: TypeScript Errors in Server Components

**Cause**: TypeScript augmentation not found or incorrect module path.

**Solution**: Verify `src/types/next-auth.d.ts` exists and imports are correct.

---

## Files Generated

### Core Files

- ✅ `auth.ts` - Central Auth.js configuration
- ✅ `proxy.ts` or `middleware.ts` - Session management
- ✅ `.env.local` - Environment variables with provider credentials
- ✅ `src/types/next-auth.d.ts` - TypeScript augmentation

### Route Handlers

- ✅ `src/app/api/auth/[...nextauth]/route.ts` - Auth endpoint

### Helper Utilities

- ✅ `src/lib/auth-utils.ts` - Session access helpers
- ✅ `src/components/sign-in-button.tsx` - OAuth button component

### Example Pages

- ✅ `src/app/auth/signin/page.tsx` - Sign-in page
- ✅ `src/app/dashboard/page.tsx` - Protected dashboard example
- ✅ `src/app/auth/error/page.tsx` - Error handling (optional)

---

## References

- **Auth.js Documentation**: https://authjs.dev
- **Installation Guide**: https://authjs.dev/getting-started/installation?framework=next.js
- **Providers**: https://authjs.dev/getting-started/providers
- **Session Management**: https://authjs.dev/getting-started/session-management/get-session
- **TypeScript**: https://authjs.dev/getting-started/typescript
- **Migrating from v4**: https://authjs.dev/getting-started/migrating-to-v5

---

## Next Steps

1. **Enhanced Provider Support**: Add Okta, Microsoft Entra, LinkedIn providers
2. **Database Session Strategy**: Support database-backed sessions with adapters
3. **RBAC Generator**: Generate role-based access control patterns
4. **Email Provider**: Add Resend/SendGrid email verification flows
5. **Admin Dashboard**: Create NextAuth session management dashboard

---

## Support & Contributing

For issues or contributions, see the main project repository and CONTRIBUTING.md.

---

**Last Updated**: March 16, 2026  
**Implementation Status**: ✅ Complete
