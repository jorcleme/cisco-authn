# WorkOS CLI Architecture & UX Analysis
## Comprehensive Research Report for create-cisco-authkit

**Research Date:** March 6, 2026  
**Repository:** https://github.com/workos/cli  
**Version Analyzed:** v0.9.0  

---

## 1. REPO OVERVIEW & PURPOSE

### Mission
WorkOS CLI is an **AI-powered wizard** that automatically integrates WorkOS AuthKit (OIDC/SAML) into applications. It uses Claude AI to intelligently adapt to project structures and generate idiomatic integration code.

### Key Stats
- **Language:** TypeScript + React (for TUI components)
- **Package Manager:** pnpm 10.28.2
- **Node.js Requirement:** >=20.20
- **Entry Point:** `dist/bin.js` (compiled from `src/bin.ts`)
- **Installation:** `npx workos` or `npm install -g workos`

### Scope
- **5 JS Frameworks:** Next.js, React Router v7+, TanStack Start, React SPA, Vanilla JS/TS
- **15+ Language Integrations:** Python, Go, Elixir, Ruby, Kotlin, PHP, .NET, Node.js, etc.
- **Multi-faceted CLI:** Installation wizard + resource management + diagnostics

### High-Level Architecture
```
bin.ts (yargs CLI router)
  ↓
commands/ (install, org, user, role, seed, setup-org, debug-sso, etc.)
  ↓
run.ts + installer-core.ts (XState machine for install flow)
  ↓
agent-runner.ts (Claude Agent SDK integration)
  ↓
framework-specific configs (FrameworkConfig interface)
  ↓
Generated code files to project
```

---

## 2. COMMANDS EXPOSED

### Install/Setup Commands
| Command | Purpose | Interaction |
|---------|---------|-------------|
| `install` | Main entry point (interactive or headless) | Interactive prompts or flags |
| `dashboard` | Visual TUI for installation (experimental) | Ink/React components |
| `doctor` | Diagnose WorkOS integration issues | Auto-detect problems |
| `install-skill` | Install AuthKit skills to coding agents | Agent integration |

### Authentication Commands
| Command | Purpose |
|---------|---------|
| `login` | OAuth device flow (browser-based) |
| `logout` | Clear stored credentials |
| `auth status` | Check authentication state |

### Environment Management
| Command | Purpose |
|---------|---------|
| `env add [name] [apiKey]` | Add environment (interactive if no args) |
| `env remove <name>` | Remove environment |
| `env switch [name]` | Switch active environment |
| `env list` | List all environments with active indicator |

**Storage:** System keyring via `@napi-rs/keyring` with `~/.workos/config.json` fallback

### Resource Management (20+ commands)
#### Organization
- `organization create <name> [domain:state ...]`
- `organization list/get/update/delete`

#### User / Role / Permission
- `user get/list/update/delete`
- `role list/get/create/update/delete`
- `permission list/get/create/update/delete`

#### Access Control
- `membership list/get/create/update/delete/deactivate/reactivate`
- `invitation list/get/send/revoke/resend`
- `api-key list/create/validate/delete` (per-org)

#### Directory & Sync
- `directory list/get/delete/list-users/list-groups`
- `event list` (query events)
- `audit-log create-event/export/list-actions/get-schema`

#### Configuration & Webhooks
- `config redirect add <uri>`
- `config cors add <origin>`
- `config homepage-url set <url>`
- `connection list/get/delete`
- `session list/revoke`
- `webhook list/create/delete`
- `portal generate-link` (Admin Portal)
- `vault list/get/create/update/delete` (encrypted secrets)
- `org-domain get/create/verify/delete`

### Workflow Commands (Compound Operations)
1. **seed** — Declarative YAML-based resource provisioning + teardown
2. **setup-org** — One-shot org creation with optional domain + roles
3. **onboard-user** — Send invitation + assign role + optional wait for acceptance
4. **debug-sso** — Diagnose SSO connection state + auth events
5. **debug-sync** — Diagnose directory sync state + stalled sync detection

---

## 3. UX/PROMPT FLOW

### Interactive Install Flow (TTY Mode)
```
1. "Welcome to WorkOS AuthKit installer (agent-powered)"
2. [Framework Detection] "Detected: Next.js (app router)"
3. [Credentials] "Enter API Key (sk_test_...)" → masked input
4. [Git Check] "Checking git status..." → detect dirty state
5. [Branch Prompt] "Create a feature branch?" (if dirty)
6. [Agent Spinner] "Setting up WorkOS AuthKit..." (with progress)
7. [Validation] "Validating TypeScript, imports..." (quick checks)
8. [Success] "✅ Integration complete!"
   - "Analyzed your Next.js project..."
   - "Created auth routes, middleware..."
   - "✏️  Next steps: npm run dev, test login"
```

### Non-TTY / Headless Flow (CI, Agents)
```
Input: workos install --api-key sk_test_xxx --client-id client_xxx --no-commit
Output (NDJSON, one per line):
  {"type":"detection:complete","integration":"nextjs","timestamp":"2026-03-06T..."}
  {"type":"agent:start","timestamp":"..."}
  {"type":"agent:progress","message":"Analyzing project...","timestamp":"..."}
  {"type":"validation:complete","passed":true,"timestamp":"..."}
  {"type":"complete","success":true,"timestamp":"..."}
```

### Prompt Masking & Redaction
- **Input:** API key input masked with asterisks (`****...X6Y`)
- **Logs:** Credentials redacted to `sk_test_...X6Y` format
- **Storage:** Keys kept in `.env.local` (automatically .gitignored)

### Exit Codes
| Code | Meaning |
|------|---------|
| 0 | Success |
| 1 | General error |
| 2 | Cancelled/aborted |
| 4 | Authentication required |

### Environment Variables for Control
```bash
WORKOS_API_KEY=sk_test_xxx              # API key (auto-resolved)
WORKOS_NO_PROMPT=1                      # Force non-interactive + JSON
WORKOS_FORCE_TTY=1                      # Force interactive even when piped
WORKOS_TELEMETRY=false                  # Disable telemetry
```

---

## 4. GENERATED FILE STRUCTURE

### Framework-Independent Outputs
1. **.env.local** - Contains:
   - `WORKOS_API_KEY` (if API key required)
   - `WORKOS_CLIENT_ID` (always)
   - `WORKOS_REDIRECT_URI` or `NEXT_PUBLIC_WORKOS_REDIRECT_URI`
   - `WORKOS_COOKIE_PASSWORD` (auto-generated, cryptographically secure)

2. **.gitignore update** - Adds `.env.local` if not present

3. **Framework-Specific Routes & Components** (generated by Claude agent):
   - Authentication callbacks
   - Sign-in/sign-out routes
   - Protected middleware
   - User display components (name, email, logout button)

### Next.js Specifics
- `app/api/callback/route.ts` (OAuth callback)
- `app/api/logout/route.ts` (session termination)
- `middleware.ts` (route protection)
- `NEXT_PUBLIC_WORKOS_REDIRECT_URI` (client-side redirect)

### React Router
- `routes/callback.tsx` (OAuth handler)
- `routes/logout.tsx` (session clear)
- `lib/auth-context.tsx` (UserContext provider)

### TanStack Start
- Similar to React Router but with TanStack's file-based routing

### React SPA
- `src/auth.ts` (initialization)
- `src/components/AuthGuard.tsx`
- `src/pages/callback.tsx`

### Vanilla JS/TS
- `.html` file with inline script tags
- Manual SDK integration

---

## 5. AUTH FLOW IMPLEMENTATION PATTERNS

### Token Management
1. **Device Flow (for CLI itself)**
   - Users run `workos login`
   - Browser opens to OAuth endpoint
   - CLI polls for token via `device-auth.ts`
   - Token stored in keyring + file fallback
   - Access tokens **not persisted long-term** for security

2. **Application Auth (in generated code)**
   - Uses WorkOS AuthKit SDK
   - OAuth/SAML redirection to WorkOS login
   - Callback handler exchanges code for session
   - Session cookie stored (secure, httpOnly)

### Redirect URI Handling
- **Detection:** Analyzes framework to find default dev port (3000, 3001, 5173, etc.)
- **Override:** `--redirect-uri <uri>` flag for custom URLs
- **Auto-config:** Calls WorkOS API to update dashboard redirect URIs
- **Framework-Aware:** Next.js uses `NEXT_PUBLIC_` prefix for client-side env vars

### Session Management
```typescript
// Generated code pattern (Next.js example):
const session = await getSession(request);
if (!session) {
  // Redirect to login
}
```

### Credential Proxy & Refresh
- `credential-proxy.ts` — Token refresh for long-running operations
- `token-refresh.ts` — Background refresh mechanism
- `background-refresh.ts` — Actor-based refresh loop

### Security Practices
- Secrets stored in `.env.local` (not .env)
- `.env.local` auto-added to `.gitignore`
- Cookie password auto-generated (32-byte hex)
- API keys masked in prompts & logs
- Non-interactive mode defaults to JSON (structured errors)

---

## 6. CONFIGURATION / ENV VAR PATTERNS

### .env.local Structure
```bash
# Server-side (required for API calls)
WORKOS_API_KEY=sk_test_abcdef123456789

# Client-side (shared)
WORKOS_CLIENT_ID=client_abcdef123456789

# Redirect (framework-specific)
WORKOS_REDIRECT_URI=http://localhost:3000/api/callback
# or for Next.js:
NEXT_PUBLIC_WORKOS_REDIRECT_URI=http://localhost:3000/api/callback

# Security (auto-generated)
WORKOS_COOKIE_PASSWORD=a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6
```

### Framework-Specific Env Vars
**Next.js:**
- Uses `NEXT_PUBLIC_` prefix for client-side redirect URI
- Auto-generates `WORKOS_COOKIE_PASSWORD` for session cookies

**React SPA:**
- Client-only, no API key
- Just `WORKOS_CLIENT_ID` and redirect URI (in index.html or .env)

**React Router / TanStack:**
- Server-side API key required
- Standard `WORKOS_API_KEY`, `WORKOS_CLIENT_ID`

### Config Resolution Priority
1. Environment variable (`WORKOS_API_KEY`)
2. `--api-key` flag
3. Active environment config (from `env list`)
4. Prompt user interactively

### Environment Profiles
```bash
workos env add development sk_test_xxx     # Store dev credentials
workos env add production sk_live_yyy      # Store prod credentials
workos env switch production               # Switch active
workos env list                            # Show all with active indicator
```

---

## 7. KEY DIFFERENTIATORS VS CISCO APPROACH

### WorkOS Advantages
| Feature | WorkOS | Cisco Approach |
|---------|--------|----------------|
| **AI Agent** | Claude (paid via llm-gateway or direct API key) | Likely no AI integration yet |
| **Framework Support** | 15+ languages (Python, Go, Elixir, etc.) | Likely JS-focused initially |
| **State Machine** | XState for complex flows (git, auth, validation) | Likely simpler imperative flow |
| **Output Modes** | Explicit JSON mode + auto-detection for non-TTY | Likely only human-readable |
| **Validation** | Integrated validation with retry + agent correction | Likely post-install only |
| **Telemetry** | Built-in, anonymous usage tracking | To be determined |
| **Multi-Environment** | Support for dev/staging/prod configs | Single env likely |
| **Keyring Storage** | System keyring + file fallback | Likely .env file only |
| **Error Handling** | Structured JSON errors on stderr | String-based errors likely |

### Where Cisco Could Improve on WorkOS
1. **Cisco-Specific Auth:** OIDC config for Cisco Okta/AD
2. **Simpler UX:** Fewer commands (start with install + basic mgmt)
3. **Focused Scope:** 6 frameworks vs 15 languages
4. **Internal Integration:** Mesh with Cisco internal tools/dashboards
5. **Better Prompt UX:** Less reliance on AI, more opinionated scaffolding

---

## 8. TOP 5 PATTERNS WE SHOULD STEAL FOR CISCO-AUTHKIT

### Pattern 1: XState Machine for Installation Flow
**Why:** Handles complex async flows (git checks, auth, validation, agent execution) as a single coherent state machine.

**Implementation:**
```typescript
export const installerMachine = setup({
  types: { context: InstallerMachineContext, input: InstallerMachineInput, events: InstallerMachineEvent },
  actions: { emitDetectionStart, emitGitChecking, emitAgentStart, ... },
  actors: { detectFramework, validateGit, runAgent, ... }
});

// Allows UI adapters to subscribe to state transitions
interpreter.on('state:enter', (e) => { console.log(`Entered: ${e.state}`) })
```

**For Cisco:** Replace the linear `step1 → step2 → step3` with a state machine for better error recovery + resume capability.

---

### Pattern 2: FrameworkConfig Interface
**Why:** Each framework is just a config object. Adding a new framework = copy config, no boilerplate.

**Implementation:**
```typescript
export const config: FrameworkConfig = {
  metadata: { name, integration, docsUrl, ... },
  detection: { packageName, getVersion, ... },
  environment: { requiresApiKey, getEnvVars, uploadToHosting },
  analytics: { getTags, ... },
  ui: { successMessage, getOutroChanges, getOutroNextSteps, ... }
};

export async function run(options: InstallerOptions): Promise<string> {
  return runAgentInstaller(config, options);
}
```

**For Cisco:** Adopt this pattern. Each framework = 100-150 lines of config, no framework-specific branching logic.

---

### Pattern 3: Dual Output Modes (Human + JSON)
**Why:** Same CLI works for terminals and CI/agents.

**Implementation:**
```typescript
// Single source of truth for output
export function resolveOutputMode(jsonFlag?: boolean): OutputMode {
  if (jsonFlag) return 'json';
  if (!process.stdout.isTTY) return 'json'; // Auto-detect non-TTY
  return 'human';
}

// Use throughout:
if (isJsonMode()) {
  console.log(JSON.stringify({ status: 'ok', data }));
} else {
  console.log(chalk.green('Success!'));
}
```

**For Cisco:** Makes CLI agent-friendly from day 1. No separate "headless" mode needed.

---

### Pattern 4: Security-First Env Var Handling
**Why:** Credentials never appear in logs or user output.

**Implementation:**
```typescript
// 1. Input masking
input: { mask: '*' } // in clack prompts

// 2. Log redaction
export function redactCredentials(obj: any): any {
  return JSON.stringify(obj).replace(/sk_test_[a-zA-Z0-9]+/g, 'sk_test_...XXX');
}

// 3. Storage
writeEnvLocal(dir, { WORKOS_API_KEY: key }); // .env.local auto-.gitignore'd
credential-store.ts // keyring + file fallback
```

**For Cisco:** Users must never see API keys. Implement masking + redaction + secure storage from day 1.

---

### Pattern 5: NDJSON Streaming for Headless Installer
**Why:** Agents can monitor progress and adapt based on real-time events.

**Implementation:**
```typescript
// Headless installer emits NDJSON events
workos install --api-key sk_xxx --client-id client_xxx --no-commit
# Output:
# {"type":"detection:complete","integration":"nextjs","timestamp":"..."}
# {"type":"agent:start","timestamp":"..."}
# {"type":"agent:progress","message":"...","timestamp":"..."}
# {"type":"validation:complete","passed":true,"issues":[...],"timestamp":"..."}
# {"type":"complete","success":true,"timestamp":"..."}
```

**For Cisco:** Skip polling. Emit event streams so orchestrators (Slack bots, GitHub Actions, etc.) get real-time updates.

---

## BONUS: Architecture Insights

### Tech Stack Highlights
- **Agent Framework:** `@anthropic-ai/claude-agent-sdk` (~0.2.62)
- **State Machine:** `xstate` v5.28.0
- **CLI Framework:** `yargs` v18
- **Prompts:** `@clack/prompts` 1.0.1 (better UX than inquirer)
- **TUI:** `ink` v6.8.0 + React for dashboard
- **Credential Storage:** `@napi-rs/keyring` (native system keyring)
- **Validation:** Custom `validation/` module with JSON schema rules

### Developer Experience
- Watch mode: `pnpm dev` (builds, links globally, watches)
- Testing: `vitest` with evaluation framework for integration testing
- Code quality: `oxfmt` + `oxlint` (Rust-based, faster)
- Logs: `~/.workos/logs/workos-{timestamp}.log` (up to 10 kept)

---

## SUMMARY

WorkOS CLI is a **mature, production-ready** scaffolder with deep thought around:
1. **Agent integration** (uses Claude for code generation)
2. **Multi-framework support** (registry-based auto-discovery)
3. **Non-TTY friendliness** (JSON output, NDJSON streaming)
4. **Security** (masking, redaction, keyring storage)
5. **State machine orchestration** (complex async flows)

For Cisco AuthKit, adopt their patterns (XState, FrameworkConfig, JSON output, security) but simplify the scope and focus on Cisco-specific auth scenarios (Okta integration, internal dashboards, etc.).

