# React Router v7 + Auth.js Integration Template

A production-ready template for integrating Auth.js (@auth/core) with React Router v7 using a custom Cisco Identity OIDC provider.

## Overview

This template demonstrates:
- **Framework-agnostic Auth.js** (@auth/core v0.34.3) - no framework-specific packages required
- **Custom OIDC Provider** - Cisco Identity integration pattern
- **JWT Session Strategy** - No database required, HTTP-only cookies
- **Server-Side Route Protection** - Using React Router loaders
- **SSR Compatible** - Full server-side rendering support

## Project Structure

```
src/app/
├── auth/
│   ├── auth.config.ts         # Auth.js configuration & Cisco OIDC provider
│   └── auth.server.ts         # Server utilities (handleAuthAction, getSession, requireAuth)
├── routes/
│   ├── +auth.$action.tsx      # Catch-all route for /auth/* endpoints
│   ├── index.tsx              # Home page with sign-in
│   ├── dashboard.tsx          # Protected route example
│   └── root.tsx               # Root layout
└── hooks/
    └── (useSession, etc.)
```

## Quick Start

### 1. Environment Setup

Copy `.env.example` to `.env` and fill in your Cisco Identity credentials:

```bash
cp .env.example .env
```

```env
# Generate with: openssl rand -hex 32
AUTH_SECRET=your-32-char-random-secret

# Cisco Identity OIDC credentials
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

Visit `http://localhost:3000` and click "Sign In with Cisco Identity"

### 4. Test Protected Routes

After signing in, navigate to `/dashboard` to see the protected route in action.

## Key Files Explained

### `auth/auth.config.ts`

Defines the Auth.js configuration including:
- Custom `CiscoIdentity()` OIDC provider function
- JWT session strategy (30-day expiry)
- Callback handlers for JWT encoding, session retrieval, and sign-in logic
- Optional domain-based authorization (AUTH_ALLOWED_DOMAINS)

```typescript
export const authConfig: AuthConfig = {
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  secret: process.env.AUTH_SECRET,
  providers: [CiscoIdentity({ ... })],
  callbacks: { jwt, session, signIn, redirect },
}
```

### `auth/auth.server.ts`

Server utilities for authentication:

- **`handleAuthAction(request)`** - Processes Auth.js requests from `/auth/*` routes
- **`getSessionFromRequest(request)`** - Extracts session from HTTP-only cookies (simplified)
- **`requireAuth(request)`** - Throws 401 if not authenticated (for use in loaders)

### `routes/+auth.$action.tsx`

Catch-all route handler that processes ALL Auth.js endpoints:
- POST `/auth/signin` - Initiate sign-in flow
- POST `/auth/signout` - Sign out and clear session
- GET `/auth/callback/cisco-identity` - OAuth callback handler
- GET `/auth/error` - Error page

Both `loader` and `action` exports delegate to `handleAuthAction()`.

### `routes/dashboard.tsx`

Example of a **protected route**:

```typescript
export async function loader({ request }: Route.LoaderArgs) {
  const session = await requireAuth(request)  // Throws 401 if not authenticated
  return { user: session?.user }
}
```

The loader runs on the server before the component renders, ensuring unauthenticated users cannot access protected content.

## Authentication Flow

```
1. User clicks "Sign In with Cisco Identity"
2. → Redirected to: /auth/signin?callbackUrl=/dashboard
3. → Auth.js generates PKCE challenge + state param
4. → User redirected to Cisco Identity login
5. → After successful login, redirected to: /auth/callback/cisco-identity?code=...&state=...
6. → Auth.js exchanges code for access token (server-side)
7. → JWT session created and stored in HTTP-only cookie
8. → User redirected back to /dashboard
9. → Loader verifies session, component renders with user data
```

### PKCE Protection

Auth.js automatically handles PKCE (Proof Key for Code Exchange) to prevent authorization code interception attacks. No additional configuration needed.

## Important Considerations

### 1. **Session Verification (GOTCHA)**

The `getSessionFromRequest()` in `auth.server.ts` is **simplified** and doesn't verify JWT signatures. For production:

```typescript
import jwt from 'jsonwebtoken'

export async function getSessionFromRequest(request: Request): Promise<Session | null> {
  const cookie = request.headers.get("cookie") || ""
  const sessionCookie = cookie.split(";").find(c => c.includes("authjs.session-token"))
  
  if (!sessionCookie) return null

  try {
    const token = sessionCookie.split("=")[1]
    const decoded = jwt.verify(token, process.env.AUTH_SECRET!)
    return decoded as Session
  } catch (error) {
    return null
  }
}
```

### 2. **Cookie Security**

Auth.js automatically:
- Uses **HTTP-only cookies** (not accessible via JavaScript) → XSS protection
- Sets **Secure** flag on HTTPS → Prevents unencrypted transmission
- Sets **SameSite=Lax** → CSRF protection (PKCE provides additional protection)

For custom cookies in production, ensure all three flags are set.

### 3. **CORS & Credentials**

When making API requests to third-party servers from the client, you must:
- Include `credentials: 'include'` to send cookies
- Ensure your API server responds with `Access-Control-Allow-Credentials: true`
- Specify exact origin in `Access-Control-Allow-Origin` (not `*`)

### 4. **Token Refresh (Not Implemented)**

The template **does not implement token refresh**. The JWT expiry is set to 30 days. If you need:
- Shorter-lived access tokens with refresh tokens
- Implement the `jwt` callback to check expiry and refresh on-demand
- Or implement a refresh endpoint that calls Auth.js

### 5. **Redirect URL Registration**

On the Cisco Identity provider side, register this callback URL:

```
http://localhost:3000/auth/callback/cisco-identity
```

(In production, use your actual domain)

### 6. **Role-Based Access Control**

To add roles/permissions, extend the `CiscoIdentityProfile` interface and populate in the `jwt` callback:

```typescript
async jwt({ token, profile }) {
  if (profile?.roles) {
    token.roles = profile.roles
  }
  return token
}
```

Then use in loaders:

```typescript
export async function loader({ request }: Route.LoaderArgs) {
  const session = await requireAuth(request)
  if (!session?.user?.roles?.includes('admin')) {
    throw new Response("Forbidden", { status: 403 })
  }
  return { user: session.user }
}
```

### 7. **Multiple Providers**

To add additional OIDC providers, add to the `providers` array:

```typescript
providers: [
  CiscoIdentity({ ... }),
  OtherProvider({ ... }),
],
```

### 8. **Session Expiry Handling**

The `maxAge` and `updateAge` settings control:
- **maxAge (30 days)**: Maximum session lifetime
- **updateAge (24 hours)**: How often to refresh the JWT cookie

Users are forced to re-authenticate after 30 days. Idle users' JWT is updated every 24 hours.

## Testing

### Manual Testing Checklist

1. ✅ Start server: `npm run dev`
2. ✅ Visit home page: http://localhost:3000
3. ✅ Click "Sign In with Cisco Identity"
4. ✅ Verify callback returns to /dashboard
5. ✅ Verify user info displays correctly
6. ✅ Click "Sign Out" and verify session cleared
7. ✅ Try accessing /dashboard without session → should redirect to signin
8. ✅ Check Network tab → `authjs.session-token` cookie is HTTP-only

### Integration Testing (Example)

```typescript
// __tests__/auth.test.ts
import { test, expect } from 'bun:test'
import { handleAuthAction } from '~/auth/auth.server'

test('POST /auth/signin redirects to provider', async () => {
  const request = new Request('http://localhost:3000/auth/signin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'email=test@cisco.com',
  })
  
  const response = await handleAuthAction(request)
  expect(response.status).toBe(302) // Redirect
  expect(response.headers.get('location')).toContain('identity.cisco.com')
})
```

## Troubleshooting

### Issue: "Invalid callback URL"

**Solution**: Ensure the callback URL matches exactly in both:
1. `.env` → `AUTH_CISCO_ISSUER`
2. Cisco Identity provider config
3. Default: `http://localhost:3000/auth/callback/cisco-identity`

### Issue: "Session not persisting across requests"

**Solution**: 
- Check that cookies are being sent: DevTools → Application → Cookies → `authjs.session-token`
- Verify `trustHost: true` in `auth.config.ts` (required for reverse proxies)
- Check `AUTH_SECRET` is set and consistent

### Issue: "Cannot find module '@auth/core'"

**Solution**: Install dependencies:
```bash
npm install @auth/core
```

## Deployment

### Environment Variables (Production)

Set these on your hosting platform:

```env
AUTH_SECRET=<generated-random-secret>
AUTH_CISCO_CLIENT_ID=<production-client-id>
AUTH_CISCO_CLIENT_SECRET=<production-client-secret>
AUTH_CISCO_ISSUER=https://identity.cisco.com
NODE_ENV=production
```

### Build & Deploy

```bash
npm run build       # Creates optimized build
npm start          # Serves production build
```

## Advanced Topics

### Custom Callback Redirect

```typescript
// In auth.config.ts
callbacks: {
  async redirect({ url, baseUrl }) {
    // Custom logic: redirect admins to /admin, others to /dashboard
    if (url.startsWith("/")) return `${baseUrl}${url}`
    if (new URL(url).origin === baseUrl) return url
    return `${baseUrl}/dashboard`
  }
}
```

### Sign-In Validation

```typescript
// In auth.config.ts
callbacks: {
  async signIn({ profile }) {
    // Reject users not from allowed domains
    const allowed = ['cisco.com']
    const domain = profile?.email?.split('@')[1]
    return allowed.includes(domain)
  }
}
```

### Session Customization

```typescript
// In auth.config.ts
callbacks: {
  async session({ session, token }) {
    session.user.id = token.sub
    session.user.roles = token.roles
    return session
  }
}
```

## Security Checklist

- ✅ HTTP-only cookies (Auth.js default)
- ✅ PKCE (Auth.js default)
- ✅ CSRF protection via SameSite cookies (Auth.js default)
- ✅ XSS protection via Content-Security-Policy (recommended)
- ✅ Validate `AUTH_SECRET` is 32+ characters
- ✅ Use HTTPS in production
- ✅ Implement token refresh if using short-lived tokens
- ✅ Validate redirect URLs (Auth.js default)

## Resources

- [Auth.js Documentation](https://authjs.dev)
- [Auth.js Core API](https://authjs.dev/reference/core)
- [React Router v7 Actions](https://reactrouter.com/start/framework/actions)
- [OAuth 2.0 with PKCE](https://oauth.net/2/pkce/)
- [Cisco Identity Documentation](https://developer.cisco.com/docs/identity)

## License

MIT
