# Auth Setup — {{PROJECT_NAME}}

## What You Chose

- **Audience**: {{AUDIENCE_LABEL}}
- **Provider**: {{PROVIDER_LABEL}}
- **Auth Flow**: {{FLOW_LABEL}}
- **Framework**: {{FRAMEWORK_LABEL}}

## Step 1: Register Your App in SSO Tools

1. Go to [SSO Tools](https://myid-sso.cisco.com/) and sign in
2. Create a new application registration
3. Select application type: **Web Application** (server-side)
4. Set the redirect URI to: `https://your-domain.com{{CISCO_CALLBACK_PATH}}`
5. Note your `CLIENT_ID` and `CLIENT_SECRET`

## Step 2: Configure Environment Variables

Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
```

Then edit `.env`:
```
CISCO_CLIENT_ID=<your-client-id-from-myid-sso>
CISCO_CLIENT_SECRET=<your-client-secret-from-myid-sso>
CISCO_DISCOVERY_URL={{CISCO_DISCOVERY_URL}}
```

> **Security**: Never commit `.env` to version control. It is gitignored by default.

## Step 2.5: Configure Cisco Artifactory for `@cisco` Packages

The generated project includes a scoped `.npmrc` for Cisco packages:

```ini
@cisco:registry=https://repo-art.cisco.com/artifactory/api/npm/npm-remote/
//repo-art.cisco.com/artifactory/api/npm/npm-remote/:_authToken=<CISCO_ARTIFACTORY_TOKEN>
//repo-art.cisco.com/artifactory/api/npm/npm-remote/:email=<CISCO_ARTIFACTORY_EMAIL>
//repo-art.cisco.com/artifactory/api/npm/npm-remote/:always-auth=true
```

Update the placeholders with your Artifactory token and email before installing dependencies that include `@cisco/*` packages.

## Step 3: How Auth Works in This App

1. User visits any protected route → redirected to `/auth/login`
2. `/auth/login` fetches the OIDC discovery document from `{{CISCO_DISCOVERY_URL}}` to resolve the authorization endpoint
3. User is redirected to the provider's authorization endpoint
4. User authenticates with {{PROVIDER_LABEL}}
5. Provider redirects to `{{CISCO_CALLBACK_PATH}}` with an authorization code
6. Server resolves the token endpoint from the discovery document (cached)
7. Server exchanges the code for tokens at the discovered token endpoint
8. Session cookie is set → user is authenticated

## Protecting Routes

Use `requireAuth()` in any page server load function:

```typescript
// src/routes/dashboard/+page.server.ts
import { requireAuth } from '$lib/server/auth';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const user = await requireAuth(event); // redirects to /auth/login if not authenticated
  return { user };
};
```

## Environment Variables Reference

| Variable | Required | Description |
|----------|----------|-------------|
| `CISCO_CLIENT_ID` | Yes | OAuth client ID from the Self-Service Tool (myid-sso) |
| `CISCO_CLIENT_SECRET` | Yes | OAuth client secret from the Self-Service Tool (myid-sso) |
| `CISCO_DISCOVERY_URL` | Yes | OIDC discovery endpoint |
| `CISCO_CALLBACK_PATH` | No | Default: `{{CISCO_CALLBACK_PATH}}` |
| `CISCO_LOGOUT_PATH` | No | Default: `{{CISCO_LOGOUT_PATH}}` |
