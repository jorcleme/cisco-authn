# Auth.js v5 + Next.js App Router: Complete Research Report

**Date**: March 16, 2026  
**Status**: Production-Ready Specifications  
**Package**: `next-auth@beta` (Auth.js v5)

---

## 1. AUTH.JS V5 NEXT.JS APP ROUTER SETUP

### Required Files Structure

```
project-root/
├── auth.ts                                    # Central config (root)
├── proxy.ts                                   # Session keepalive (Next.js 16+)
├── app/
│   ├── api/
│   │   └── auth/
│   │       └── [...nextauth]/
│   │           └── route.ts                  # Route handler
│   ├── layout.tsx                            # SessionProvider wrapper (if using useSession)
│   └── ...pages
└── .env.local                                # Environment variables
```

### auth.ts (Central Configuration)

**Location**: Project root  
**Exports**: `auth`, `handlers`, `signIn`, `signOut`

```typescript
// auth.ts
import NextAuth from "next-auth"
import GitHub from "next-auth/providers/github"
import Google from "next-auth/providers/google"
import Credentials from "next-auth/providers/credentials"

export const { auth, handlers, signIn, signOut } = NextAuth({
  providers: [
    GitHub,
    Google,
    Credentials({
      credentials: {
        email: {},
        password: {},
      },
      authorize: async (credentials) => {
        // Your custom auth logic
        return user // or null
      },
    }),
  ],
  pages: {
    signIn: "/auth/signin",      // optional: custom signin page
    error: "/auth/error",         // optional: custom error page
  },
  callbacks: {
    authorized: async ({ auth }) => {
      return !!auth               // Used in proxy for route protection
    },
    async session({ session, token, user }) {
      // Customize session if needed
      return session
    },
  },
})
```

### Route Handler: app/api/auth/[...nextauth]/route.ts

```typescript
// app/api/auth/[...nextauth]/route.ts
import { handlers } from "@/auth"

export const { GET, POST } = handlers
```

**Key Points**:
- Must be an **App Router** route handler
- Rest of app can remain in Pages Router if gradually migrating
- Export only `GET` and `POST` from `handlers`

### Proxy File: proxy.ts (Next.js 16+)

**Location**: Project root  
**Next.js < 16**: Use `middleware.ts` with `export { auth as middleware }`

```typescript
// proxy.ts (Next.js 16+)
export { auth as proxy } from "@/auth"

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
}
```

**OR with custom logic**:

```typescript
// proxy.ts
import { auth } from "@/auth"

export const proxy = auth((req) => {
  if (!req.auth && req.nextUrl.pathname !== "/login") {
    const newUrl = new URL("/login", req.nextUrl.origin)
    return Response.redirect(newUrl)
  }
})

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
}
```

---

## 2. REQUIRED NPM PACKAGES

### Installation

```bash
# Primary package (beta for v5)
npm install next-auth@beta

# For credentials/email + password flows
npm install bcryptjs zod

# Optional: For database persistence (JWT is default)
npm install @auth/prisma-adapter @prisma/client

# TypeScript support (built-in)
npm install -D typescript @types/node
```

### Package Versions & Peer Dependencies

| Package | Version | Notes |
|---------|---------|-------|
| `next-auth` | `@beta` (v5.x) | Core auth library |
| `react` | `>=18.2` | Peer dependency |
| `react-dom` | `>=18.2` | Peer dependency |
| `next` | `>=14.0` | Minimum Next.js 14 required |
| `@auth/prisma-adapter` | `^1.0` | If using Prisma ORM |
| `@prisma/client` | `^5.0` | If using database strategy |
| `bcryptjs` | `^2.4.3` | Password hashing (optional) |
| `zod` | `^3.22` | Schema validation (optional) |

### Import Paths (v5 Specific)

```typescript
// Core exports
import NextAuth from "next-auth"
import { auth } from "@/auth"
import { signIn, signOut } from "@/auth"

// Providers (all from "next-auth/providers/...")
import GitHub from "next-auth/providers/github"
import Google from "next-auth/providers/google"
import Credentials from "next-auth/providers/credentials"

// React hooks (client-side)
import { useSession, SessionProvider } from "next-auth/react"

// Types
import type { DefaultSession, NextAuthConfig } from "next-auth"
```

---

## 3. ENVIRONMENT VARIABLES (Required & Optional)

### Mandatory

```bash
# .env.local
AUTH_SECRET="your-random-secret-here"
```

**Generate AUTH_SECRET**:
```bash
bunx auth secret    # or: npm exec auth secret
```

### OAuth Provider Variables (Auto-Detected)

Auth.js v5 auto-detects variables following pattern: `AUTH_[PROVIDER]_ID` and `AUTH_[PROVIDER]_SECRET`

#### GitHub OAuth

```bash
AUTH_GITHUB_ID="your-github-oauth-app-id"
AUTH_GITHUB_SECRET="your-github-oauth-app-secret"
```

**Setup Steps**:
1. Go to [GitHub Settings → Developer Settings → OAuth Apps](https://github.com/settings/developers)
2. Create new OAuth App
3. **Authorization callback URL**: `https://yourdomain.com/api/auth/callback/github`

#### Google OAuth

```bash
AUTH_GOOGLE_ID="your-google-oauth-client-id"
AUTH_GOOGLE_SECRET="your-google-oauth-client-secret"
```

**Setup Steps**:
1. Go to [Google Cloud Console](https://console.developers.google.com/apis/credentials)
2. Create OAuth 2.0 Client ID (Web application)
3. **Authorized redirect URIs**: `https://yourdomain.com/api/auth/callback/google`
4. Enable Google+ API

#### Credentials Provider (No External Variables)

```bash
# .env.local - only requires AUTH_SECRET
AUTH_SECRET="..."
```

### Optional Variables

```bash
# URL inference (auto-detected from request headers)
# AUTH_URL="https://yourdomain.com"  # Usually not needed

# Trust proxy headers (behind reverse proxy)
# AUTH_TRUST_HOST=true

# Custom naming pattern (if not using AUTH_[PROVIDER]_*)
# AUTH_WEBAPP_GITHUB_CLIENT_ID="..."
# AUTH_WEBAPP_GITHUB_CLIENT_SECRET="..."
# Then manually pass in auth.ts:
Google({
  clientId: process.env.AUTH_WEBAPP_GOOGLE_CLIENT_ID,
  clientSecret: process.env.AUTH_WEBAPP_GOOGLE_CLIENT_SECRET,
})
```

---

## 4. MIDDLEWARE REQUIREMENTS (proxy.ts / middleware.ts)

### Next.js 16+ (proxy.ts)

```typescript
// proxy.ts
export { auth as proxy } from "@/auth"

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
}
```

### Next.js < 16 (middleware.ts)

```typescript
// middleware.ts
export { auth as middleware } from "@/auth"

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
}
```

### Advanced Proxy with Custom Logic

```typescript
// proxy.ts
import { auth } from "@/auth"
import { NextRequest } from "next/server"

export const proxy = auth(function proxy(req: NextRequest) {
  // req.auth contains session if authenticated
  
  if (!req.auth) {
    // User not authenticated
    if (req.nextUrl.pathname.startsWith("/dashboard")) {
      const loginUrl = new URL("/auth/signin", req.nextUrl.origin)
      loginUrl.searchParams.set("callbackUrl", req.nextUrl.toString())
      return Response.redirect(loginUrl)
    }
  }
  
  // User is authenticated, continue
  return null
})

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico).*)",
  ],
}
```

### Matcher Config Patterns

```typescript
export const config = {
  // Protect all routes except API, static files, and favicon
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
  
  // OR: Explicitly protect specific routes
  matcher: ["/dashboard/:path*", "/admin/:path*"],
  
  // OR: Complex pattern with negation
  matcher: ["/((?!api|public|_next|favicon).*)"],
}
```

---

## 5. SESSION ACCESS PATTERNS

### Server-Side Access (Recommended)

#### Server Component (Async)

```typescript
// app/dashboard/page.tsx
import { auth } from "@/auth"
import { redirect } from "next/navigation"

export default async function DashboardPage() {
  const session = await auth()
  
  if (!session?.user) {
    redirect("/auth/signin")
  }
  
  return (
    <div>
      <h1>Welcome, {session.user.name}!</h1>
      <p>Email: {session.user.email}</p>
    </div>
  )
}
```

#### Route Handler (API Route)

```typescript
// app/api/profile/route.ts
import { auth } from "@/auth"
import { NextResponse } from "next/server"

export const GET = auth(function GET(req) {
  if (req.auth) {
    return NextResponse.json({
      user: req.auth.user,
      authenticated: true,
    })
  }
  return NextResponse.json(
    { message: "Not authenticated" },
    { status: 401 }
  )
})
```

#### Server Action

```typescript
// app/actions/profile.ts
"use server"

import { auth } from "@/auth"

export async function getCurrentUser() {
  const session = await auth()
  return session?.user || null
}

export async function updateProfile(name: string) {
  const session = await auth()
  if (!session?.user?.email) {
    throw new Error("Not authenticated")
  }
  // Update user in database
  return { success: true }
}
```

### Client-Side Access (useSession Hook)

#### Setup SessionProvider in Layout

```typescript
// app/layout.tsx
import { SessionProvider } from "next-auth/react"

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html>
      <body>
        <SessionProvider>
          {children}
        </SessionProvider>
      </body>
    </html>
  )
}
```

#### Use Hook in Client Component

```typescript
// app/components/UserMenu.tsx
"use client"

import { useSession, signOut } from "next-auth/react"

export function UserMenu() {
  const { data: session, status } = useSession()
  
  if (status === "loading") return <div>Loading...</div>
  if (status === "unauthenticated") return <div>Not logged in</div>
  
  return (
    <div>
      <p>Welcome, {session?.user?.name}!</p>
      <button onClick={() => signOut()}>Sign Out</button>
    </div>
  )
}
```

---

## 6. COMMON PROVIDERS CONFIGURATION

### GitHub OAuth

```typescript
// auth.ts
import GitHub from "next-auth/providers/github"

export const { auth, handlers, signIn, signOut } = NextAuth({
  providers: [
    GitHub({
      // clientId and clientSecret auto-detected from:
      // AUTH_GITHUB_ID and AUTH_GITHUB_SECRET
      // No need to pass them explicitly if env vars are named correctly
    }),
  ],
})
```

**Or with explicit config**:

```typescript
GitHub({
  clientId: process.env.AUTH_GITHUB_ID,
  clientSecret: process.env.AUTH_GITHUB_SECRET,
  allowDangerousEmailAccountLinking: false, // default: false
})
```

### Google OAuth

```typescript
import Google from "next-auth/providers/google"

export const { auth, handlers, signIn, signOut } = NextAuth({
  providers: [
    Google({
      // Auto-detected from AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET
    }),
    // Force re-issuance of refresh token
    Google({
      authorization: {
        params: {
          prompt: "consent",
          access_type: "offline",
          response_type: "code",
        },
      },
    }),
  ],
})
```

**With email verification**:

```typescript
export const { auth, handlers, signIn, signOut } = NextAuth({
  providers: [Google],
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider === "google") {
        // Only allow verified emails from specific domain
        return (
          profile?.email_verified &&
          profile?.email.endsWith("@yourcompany.com")
        )
      }
      return true
    },
  },
})
```

### Credentials Provider (Email + Password)

```typescript
import Credentials from "next-auth/providers/credentials"
import { saltAndHashPassword } from "@/utils/password"
import { getUserFromDb } from "@/utils/db"
import { signInSchema } from "@/lib/zod"
import { ZodError } from "zod"

export const { auth, handlers, signIn, signOut } = NextAuth({
  providers: [
    Credentials({
      credentials: {
        email: {
          label: "Email",
          type: "email",
          placeholder: "john@example.com",
        },
        password: {
          label: "Password",
          type: "password",
        },
      },
      authorize: async (credentials) => {
        try {
          const { email, password } = await signInSchema.parseAsync(
            credentials
          )
          
          const pwHash = saltAndHashPassword(password)
          const user = await getUserFromDb(email, pwHash)
          
          if (!user) {
            throw new Error("Invalid credentials")
          }
          
          return user // Must return user object with: id, email, name, image?
        } catch (error) {
          if (error instanceof ZodError) {
            return null // Failed validation
          }
          throw error
        }
      },
    }),
  ],
})
```

**Validation Schema**:

```typescript
// lib/zod.ts
import { object, string } from "zod"

export const signInSchema = object({
  email: string({ required_error: "Email is required" })
    .min(1, "Email is required")
    .email("Invalid email"),
  password: string({ required_error: "Password is required" })
    .min(1, "Password is required")
    .min(8, "Password must be more than 8 characters")
    .max(32, "Password must be less than 32 characters"),
})
```

**Sign In Form (Server Action)**:

```typescript
// app/components/SignInForm.tsx
"use client"

import { signIn } from "@/auth"

export function SignInForm() {
  return (
    <form
      action={async (formData) => {
        "use server"
        await signIn("credentials", formData)
      }}
    >
      <input type="email" name="email" required />
      <input type="password" name="password" required />
      <button type="submit">Sign In</button>
    </form>
  )
}
```

---

## 7. KNOWN PITFALLS & BREAKING CHANGES (v4 → v5)

### Major Breaking Changes

| Change | v4 | v5 | Migration |
|--------|----|----|-----------|
| Import path | `next-auth/next` | `import { auth } from "@/auth"` | Update all imports |
| Middleware | `next-auth/middleware` | `import { auth as proxy } from "@/auth"` | Use proxy in proxy.ts |
| Config location | `app/api/auth/[...nextauth]/route.ts` | `auth.ts` in root | Move to root |
| Session function | `getServerSession()` | `auth()` | Single unified API |
| Minimum Next.js | 13+ | 14.0+ | Upgrade Next.js |
| OAuth 1.0 | Supported | ❌ Deprecated | Use OAuth 2.0 |
| idToken setting | Disables ID token check | Visits userinfo_endpoint | Check provider docs |
| Package name for adapters | `@next-auth/*-adapter` | `@auth/*-adapter` | Update imports |

### Cookie Prefix Change

```typescript
// v4 - cookies prefixed with "next-auth"
// v5 - cookies prefixed with "authjs"

// If migrating, old cookies won't be recognized
// Sessions will restart after upgrade
```

### Database Schema - No Breaking Changes

v5 does NOT change the database schema. However:
- OAuth 1.0 removed: `oauth_token_secret` and `oauth_token` can be removed
- Uncommon OAuth fields (e.g., `refresh_token_expires_in`) no longer required

### Edge Compatibility Gotcha

By default, Auth.js v5 uses **JWT strategy** (stateless). If using a **database adapter**, it defaults to `"database"` strategy, which requires an edge-compatible ORM (Prisma on Edge is limited).

**Solution - Split Configuration**:

```typescript
// auth.config.ts (edge-compatible, no adapter)
import GitHub from "next-auth/providers/github"
import type { NextAuthConfig } from "next-auth"

export default { providers: [GitHub] } satisfies NextAuthConfig

// auth.ts (with adapter, used in routes/server-side only)
import NextAuth from "next-auth"
import { PrismaAdapter } from "@auth/prisma-adapter"
import authConfig from "./auth.config"

const prisma = new PrismaClient()

export const { auth, handlers, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" }, // Force JWT on edge
  ...authConfig,
})

// proxy.ts (import only config, not full auth)
import authConfig from "./auth.config"
import NextAuth from "next-auth"

export const { auth: proxy } = NextAuth(authConfig)
```

### Session Rotation & Expiry

```typescript
// v4: getToken() did NOT rotate expiry
// v5: auth(req, res) AUTOMATICALLY rotates on access

// Default maxAge
export const { auth } = NextAuth({
  session: {
    maxAge: 30 * 24 * 60 * 60, // 30 days (default)
  },
})
```

### Credentials Provider Errors

```typescript
// v4 behavior unclear
// v5 specific error handling:

// If authorize returns null → redirects to signin?error=CredentialsSignin
// If authorize throws Error → caught and null returned

// Proper pattern:
authorize: async (credentials) => {
  try {
    const user = await validateCredentials(credentials)
    return user || null // Returns null if validation fails
  } catch (error) {
    return null // Any error returns null
  }
}
```

### Environment Variable Naming

```typescript
// v4: NEXTAUTH_URL, NEXTAUTH_SECRET
// v5: AUTH_SECRET, AUTH_URL (rarely needed now)

// v5 auto-detects URL from request headers
// Only AUTH_SECRET is mandatory
```

---

## 8. NEXT.JS APP ROUTER SPECIFICS

### Server Components vs Client Components

#### Server Components (Recommended)

✅ **Use `auth()` directly**

```typescript
// app/dashboard/page.tsx - Server Component by default
import { auth } from "@/auth"

export default async function Dashboard() {
  const session = await auth()
  // Direct database queries allowed
  const userData = await db.users.findOne({ email: session.user.email })
  return <div>{userData.profile}</div>
}
```

**Benefits**:
- No SessionProvider needed
- Direct database access
- Smaller JS bundle
- Secure - no token leakage
- Better SEO

#### Client Components

✅ **Use `useSession()` hook**

```typescript
// app/components/UserMenu.tsx
"use client"

import { useSession } from "next-auth/react"

export function UserMenu() {
  const { data: session, status } = useSession()
  
  return (
    <div>
      {status === "authenticated" && (
        <span>Hello, {session.user.name}</span>
      )}
    </div>
  )
}
```

**Requirements**:
- Needs `<SessionProvider>` in parent layout
- Only have access to session object (not other user data)

### Route Protection Patterns

#### Pattern 1: Proxy (Best for entire app)

```typescript
// proxy.ts
export { auth as proxy } from "@/auth"

// auth.ts
export const { auth, handlers } = NextAuth({
  callbacks: {
    authorized: async ({ auth }) => {
      return !!auth // All routes require auth
    },
  },
})
```

#### Pattern 2: Protect Specific Pages

```typescript
// app/admin/page.tsx
import { auth } from "@/auth"
import { redirect } from "next/navigation"

export default async function AdminPage() {
  const session = await auth()
  
  if (!session?.user?.role !== "admin") {
    redirect("/unauthorized")
  }
  
  return <AdminDashboard />
}
```

#### Pattern 3: Protect API Routes

```typescript
// app/api/admin/users/route.ts
import { auth } from "@/auth"
import { NextResponse } from "next/server"

export const GET = auth(function GET(req) {
  if (!req.auth?.user?.role === "admin") {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 403 }
    )
  }
  return NextResponse.json({ users: [...] })
})
```

#### Pattern 4: Dynamic Role-Based Access

```typescript
// lib/auth-utils.ts
import { auth } from "@/auth"

export async function requireAuth(requiredRole?: string) {
  const session = await auth()
  
  if (!session?.user) {
    throw new Error("Not authenticated")
  }
  
  if (requiredRole && session.user.role !== requiredRole) {
    throw new Error("Insufficient permissions")
  }
  
  return session
}

// app/dashboard/page.tsx
import { requireAuth } from "@/lib/auth-utils"

export default async function Dashboard() {
  const session = await requireAuth("user")
  return <div>Welcome {session.user.name}</div>
}
```

### TypeScript Augmentation for Custom User Properties

```typescript
// auth.ts or types.d.ts
import NextAuth, { type DefaultSession } from "next-auth"

declare module "next-auth" {
  interface User {
    id: string
    role: "admin" | "user" | "moderator"
    emailVerified: boolean
  }

  interface Session {
    user: {
      id: string
      role: "admin" | "user" | "moderator"
    } & DefaultSession["user"]
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string
    role: "admin" | "user" | "moderator"
  }
}

export const { auth } = NextAuth({
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id
        token.role = user.role
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string
        session.user.role = token.role as typeof user.role
      }
      return session
    },
  },
})
```

### Callback URL Redirect

```typescript
// After sign in, users redirect to:
// 1. ?callbackUrl= parameter if provided
// 2. pages.signIn if configured
// 3. Home page ("/")

// Example: Sign in with redirect
import { signIn } from "@/auth"

await signIn("github", {
  redirectTo: "/dashboard",
})

// In URL:
// /api/auth/signin?callbackUrl=/dashboard
```

---

## Summary Checklist for Scaffold

✅ **Files to Generate**:
- [ ] `auth.ts` - Configuration with providers
- [ ] `proxy.ts` (or `middleware.ts` for Next.js < 16) - Session keepalive
- [ ] `app/api/auth/[...nextauth]/route.ts` - Route handler
- [ ] `.env.local` - Environment variables template
- [ ] `app/layout.tsx` - SessionProvider wrapper (if using client components)
- [ ] `lib/auth-utils.ts` - Helper functions for route protection
- [ ] `types.d.ts` - TypeScript augmentation for custom session properties

✅ **Environment Variables Template**:
```
AUTH_SECRET=<generated>
AUTH_GITHUB_ID=<user-input>
AUTH_GITHUB_SECRET=<user-input>
AUTH_GOOGLE_ID=<user-input>
AUTH_GOOGLE_SECRET=<user-input>
```

✅ **Package Versions**:
- `next-auth@beta` (v5.x)
- `next@>=14.0`
- Optional: `@auth/prisma-adapter`, `bcryptjs`, `zod`

✅ **Key Implementation Notes**:
- Use `auth()` in server components (preferred)
- Use `useSession()` with SessionProvider only when needed on client
- Protect routes via proxy or individual page checks
- Always validate on server-side (never trust client)
- Default session maxAge is 30 days
- JWT is default session strategy (edge-compatible)

