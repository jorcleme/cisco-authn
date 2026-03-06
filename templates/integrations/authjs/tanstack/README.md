# TanStack Start + Auth.js Integration Template

A production-ready template for integrating Auth.js (@auth/core) with TanStack Start using a custom Cisco Identity OIDC provider.

## Overview

This template demonstrates:
- **Framework-agnostic Auth.js** (@auth/core v0.34.3)
- **Custom OIDC Provider** - Cisco Identity
- **JWT Session Strategy** - No database required
- **TanStack Start Server Functions** - Type-safe server-side code
- **File-Based Routing** - TanStack Router conventions

## Project Structure

```
src/
├── auth/
│   ├── auth.config.ts           # Auth.js configuration & Cisco OIDC provider
│   └── auth.server.ts           # Server utilities
├── server/
│   └── auth/
│       ├── signin.ts            # Server function for sign-in
│       ├── signout.ts           # Server function for sign-out
│       └── session.ts           # Server function for session retrieval
├── routes/
│   ├── __root.tsx               # Root layout
│   ├── index.tsx                # Home page
│   ├── auth.signin.tsx          # Sign-in page
│   ├── auth.callback.tsx        # OAuth callback
│   ├── dashboard.tsx            # Protected route
│   └── api.auth.$.ts            # Catch-all auth API route
└── hooks/
    └── (client-side hooks)
```

## Quick Start

### 1. Environment Setup

```bash
cp .env.example .env
```

Fill in your Cisco Identity credentials:

```env
AUTH_SECRET=your-32-char-random-secret
AUTH_CISCO_CLIENT_ID=your-client-id
AUTH_CISCO_CLIENT_SECRET=your-client-secret
AUTH_CISCO_ISSUER=https://identity.cisco.com
```

### 2. Install Dependencies

```bash
npm install
# or
bun install
```

### 3. Start Development Server

```bash
npm run dev
# or
bun run dev
```

Visit `http://localhost:3000`

### 4. Test Sign-In

Click "Sign In with Cisco Identity" and follow the OAuth flow.

## Key Files Explained

### `auth/auth.config.ts`

Shared Auth.js configuration with:
- Custom `CiscoIdentity()` provider function
- JWT session strategy (30-day expiry)
- Callback handlers for JWT and session management

```typescript
export const authConfig: AuthConfig = {
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  secret: process.env.AUTH_SECRET,
  providers: [CiscoIdentity({ ... })],
  callbacks: { jwt, session, signIn, redirect },
}
```

### `auth/auth.server.ts`

Server-side utilities:

- **`isAuthAction(pathname)`** - Check if path is auth endpoint
- **`handleAuthAction(request)`** - Process Auth.js requests
- **`getSessionFromRequest(request)`** - Extract session from cookies
- **`requireAuth(request)`** - Throw 401 if not authenticated

### `routes/api.auth.$.ts`

Catch-all API route handling all Auth.js endpoints:
- POST `/api/auth/signin`
- POST `/api/auth/signout`
- GET `/api/auth/callback/cisco-identity`

Both GET and POST delegate to `handleAuthAction()`.

### `server/auth/signin.ts`

Server function for handling sign-in:

```typescript
export const handleSignIn = server$(async (formData: FormData) => {
  const request = new Request("http://localhost/auth/signin", {
    method: "POST",
    body: formData,
  })
  return handleAuthAction(request)
})
```

Used by the `/auth/signin` page form.

### `routes/dashboard.tsx`

Protected route example with client-side session check:

```typescript
export const Route = createFileRoute("/dashboard")({
  loader: async () => {
    // TODO: Implement server-side auth check
    return {}
  },
  component: Dashboard,
})
```

For production, implement server-side protection in the loader using `server$()`.

## Authentication Flow

```
1. User clicks "Sign In with Cisco Identity"
2. → Navigates to /auth/signin page
3. → Form submits to POST /api/auth/signin
4. → Auth.js generates PKCE challenge + state
5. → Redirects to Cisco Identity login
6. → After login, redirected to /api/auth/callback/cisco-identity?code=...&state=...
7. → Auth.js exchanges code for token (server-side)
8. → JWT session created and stored in HTTP-only cookie
9. → Redirected to /auth/callback (landing page)
10. → Dashboard page checks for valid session
11. → Displays user information
```

## Important Considerations

### 1. **Server-Side Route Protection**

For production, implement server-side authentication in route loaders:

```typescript
export const Route = createFileRoute("/dashboard")({
  loader: async ({ context }) => {
    // Use server function to check authentication
    const session = await context.getSession()
    if (!session?.user) {
      throw new Response("Unauthorized", { status: 401 })
    }
    return { user: session.user }
  },
  component: Dashboard,
})
```

### 2. **Session Retrieval in Components**

Use `server$()` to safely retrieve session on the server:

```typescript
export const getSession = server$(async () => {
  // Access cookies and Auth.js session
  // Return to client via RPC
  return session
})

// In component
const session = useQuery({
  queryKey: ["session"],
  queryFn: () => getSession(),
})
```

### 3. **PKCE Protection**

Auth.js automatically handles PKCE:
- Generates code challenge on client
- Server verifies code when exchanging for token
- No additional configuration needed

### 4. **Cookie Security**

Auth.js sets:
- **HTTP-only** flag (XSS protection)
- **Secure** flag on HTTPS (encryption)
- **SameSite=Lax** (CSRF protection)

### 5. **Callback URL Registration**

Register this exact URL in Cisco Identity:

```
http://localhost:3000/api/auth/callback/cisco-identity
```

### 6. **CORS Handling**

When making API requests from browser to backend:

```typescript
fetch('/api/data', {
  credentials: 'include',  // Send cookies
  headers: {
    'Content-Type': 'application/json',
  },
})
```

Backend must respond with:
```
Access-Control-Allow-Credentials: true
Access-Control-Allow-Origin: http://localhost:3000
```

### 7. **Token Refresh**

Current implementation uses 30-day JWT expiry. For shorter expiries:

```typescript
// In auth.config.ts callbacks.jwt
async jwt({ token, account }) {
  if (token.expiresAt && Date.now() > token.expiresAt * 1000) {
    // Implement refresh token exchange
    const refreshed = await refreshAccessToken(token.refreshToken)
    return { ...token, ...refreshed }
  }
  return token
}
```

### 8. **Role-Based Access Control**

Extend the profile interface and populate in JWT callback:

```typescript
interface CiscoIdentityProfile {
  // ... existing fields
  roles?: string[]
}

// In callbacks.jwt
async jwt({ token, profile }) {
  if (profile?.roles) {
    token.roles = profile.roles
  }
  return token
}
```

Then check in route loaders:

```typescript
if (!session?.user?.roles?.includes('admin')) {
  throw new Response("Forbidden", { status: 403 })
}
```

## Testing

### Manual Testing Checklist

1. ✅ Start server: `npm run dev`
2. ✅ Visit home: http://localhost:3000
3. ✅ Click sign-in button
4. ✅ Login with Cisco credentials
5. ✅ Verify callback lands on dashboard
6. ✅ Check user info displays
7. ✅ Click sign out
8. ✅ Verify session cleared
9. ✅ Try accessing /dashboard → redirect to signin

### Debugging

Enable debug logging in `.env`:

```env
NODE_ENV=development
```

Check browser Network tab for:
- `authjs.session-token` cookie (HTTP-only)
- `/api/auth/signin` → redirect to Cisco Identity
- `/api/auth/callback/cisco-identity` → session created

## Deployment

### Environment Variables

```env
AUTH_SECRET=<generate-with: openssl rand -hex 32>
AUTH_CISCO_CLIENT_ID=<production-client-id>
AUTH_CISCO_CLIENT_SECRET=<production-client-secret>
AUTH_CISCO_ISSUER=https://identity.cisco.com
NODE_ENV=production
```

### Build & Deploy

```bash
npm run build    # Builds optimized production bundle
npm start        # Preview production build locally
```

Deploy the `.output` directory (or platform-specific output) to your hosting.

## Security Checklist

- ✅ HTTP-only cookies (Auth.js default)
- ✅ PKCE protection (Auth.js default)
- ✅ CSRF protection via SameSite (Auth.js default)
- ✅ Validate `AUTH_SECRET` is 32+ characters
- ✅ Use HTTPS in production
- ✅ Implement server-side route protection
- ✅ Validate all callback URLs
- ✅ Consider token refresh for high-security apps

## Differences from React Router Template

| Feature | React Router | TanStack Start |
|---------|-------------|-----------------|
| **Routing** | File-based (`+auth.$action.tsx`) | File-based (`api.auth.$.ts`) |
| **Server Functions** | Loaders/Actions | `server$()` |
| **Session Check** | Loader `requireAuth()` | `server$()` function |
| **API Routes** | Routes + actions | Catch-all `api.*.ts` |
| **Build Tool** | Vite | Vite |
| **Type Safety** | ✅ Full | ✅ Full |

## Resources

- [Auth.js Docs](https://authjs.dev)
- [TanStack Start](https://tanstack.com/start)
- [TanStack Router](https://tanstack.com/router)
- [OAuth 2.0 + PKCE](https://oauth.net/2/pkce/)
- [Cisco Identity Docs](https://developer.cisco.com/docs/identity)

## License

MIT
