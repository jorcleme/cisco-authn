# Auth Setup — nextjs-v5-next15-1773695813728

## What You Chose

- **Audience**: Workforce
- **Provider**: Workforce DUO
- **Auth Flow**: auth-code-server
- **Framework**: nextjs

## Step 1: Register Your App in SSO Tools

1. Go to [SSO Tools](https://myid-sso.cisco.com/) and sign in
2. Create a new application registration
3. Select application type: **Web Application** (server-side)
4. Set the redirect URI to: `https://your-domain.com/auth/callback`
5. Note your `CLIENT_ID` and `CLIENT_SECRET`

## Step 2: Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

Then edit `.env.local`:
```
CISCO_CLIENT_ID=<your-client-id-from-myid-sso>
CISCO_CLIENT_SECRET=<your-client-secret-from-myid-sso>
CISCO_DISCOVERY_URL=https://sso-{ENV_ID}.sso.duosecurity.com/oidc/your-client-id/.well-known/openid-configuration
AUTH_SECRET=<generate-with-openssl-rand-base64-32>
```

> **Security**: Never commit `.env.local` to version control. It is gitignored by default.

## Step 2.5: Configure Cisco Artifactory for `@cisco` Packages

The generated project includes a scoped `.npmrc` for Cisco packages:

```ini
@cisco:registry=https://repo-art.cisco.com/artifactory/api/npm/npm-remote/
```

Authenticate to Cisco Artifactory as yourself before installing dependencies that include `@cisco/*` packages. Use your own Cisco account or your own read-only Artifactory token — never a shared maintainer token.

One safe option is to authenticate with your package manager against the Cisco registry, for example:

```bash
npm login --registry=https://repo-art.cisco.com/artifactory/api/npm/npm-remote/ --scope=@cisco
```

If your team uses user-owned Artifactory tokens instead of interactive login, configure that token in your user-level npm config (`~/.npmrc`), not in this project.

## Step 3: How Auth Works in This App

1. User visits any protected route → redirected to `/auth/login`
2. `/auth/login` fetches the OIDC discovery document from `https://sso-{ENV_ID}.sso.duosecurity.com/oidc/your-client-id/.well-known/openid-configuration` to resolve the authorization endpoint
3. User is redirected to the provider's authorization endpoint
4. User authenticates with Workforce DUO
5. Provider redirects to `/auth/callback` with an authorization code
6. Server resolves the token endpoint from the discovery document (cached)
7. Server exchanges the code for tokens at the discovered token endpoint
8. Session cookie is set → user is authenticated

## Protecting Routes

Use `requireAuth()` in server-side entry points for your framework.

```typescript
// Next.js: src/app/dashboard/page.tsx
import { requireAuth } from '../lib/server/auth-guard';

export default async function DashboardPage() {
  const session = await requireAuth();
  return <pre>{JSON.stringify(session.user, null, 2)}</pre>;
}
```

## Environment Variables Reference

| Variable | Required | Description |
|----------|----------|-------------|
| `CISCO_CLIENT_ID` | Yes | OAuth client ID from the Self-Service Tool (myid-sso) |
| `CISCO_CLIENT_SECRET` | Yes | OAuth client secret from the Self-Service Tool (myid-sso) |
| `CISCO_DISCOVERY_URL` | Yes | OIDC discovery endpoint |
| `AUTH_SECRET` | Yes for Auth.js frameworks | Random secret used to encrypt sessions |
| `CISCO_CALLBACK_PATH` | No | Default: `/auth/callback` |
| `CISCO_LOGOUT_PATH` | No | Default: `/auth/logout` |
