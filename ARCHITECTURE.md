# `create-cisco-authn` CLI — Architecture Overview

## Part 1: High-Level Request Flow

```
User runs: bunx create-cisco-authn install [flags]
                        │
                        ▼
┌─────────────────────────────────────┐
│           index.ts (yargs)          │
│  Command registration + flag parse  │
│  --framework, --client-id, etc.     │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│      commands/install.ts            │
│  Create XState machine actor        │
│  Subscribe to state transitions     │
│  Provide actor implementations      │
└──────────────┬──────────────────────┘
               │
               ▼
       ╔═══════════════╗
       ║   DETECTING   ║  → detect.ts: config files → package.json deps
       ║               ║    If ambiguous and Copilot token exists → detect-agent.ts
       ╚═══════╤═══════╝    Result: { framework, method, confidence }
               │
               ▼
       ╔═══════════════╗
       ║   PROMPTING   ║  → prompts.ts: collect audience, provider,
       ║               ║    appType, integration, credentials, SAML
       ╚═══════╤═══════╝    Result: AuthConfig + ProjectInfo
               │
               ▼
       ╔═══════════════════╗
       ║   COPILOT AUTH    ║  → cached Copilot token?
       ║                   ║    YES → refresh/use token
       ║                   ║    NO  → GitHub device flow + /user account check
       ║                   ║          → require login ending in _cisco
       ╚═══════╤═══════════╝
               │
               ▼
       ╔═══════════════════╗
       ║  AGENT EXECUTION  ║  → copilotToken present?
       ║                   ║    YES → agent-runner.ts (Copilot scaffolds files)
       ║                   ║          → on success: jumps to VALIDATING
       ║                   ║          → on error: falls through to SCAFFOLDING
       ║                   ║    NO  → immediately falls through to SCAFFOLDING
       ╚═══════╤═══════════╝
               │
               ▼
       ╔═══════════════╗
       ║  SCAFFOLDING  ║  → scaffolder.ts: 4-layer static template system
       ║               ║    Writes files to project, generates .env.local
       ╚═══════╤═══════╝
               │
               ▼
       ╔═══════════════╗
       ║  VALIDATING   ║  → Checks written files, env vars present
       ║               ║    Produces warnings if incomplete
       ╚═══════╤═══════╝
               │
               ▼
           done ✓
```

Throughout every phase, events are emitted as **NDJSON to stdout** (`--json` mode) or **human-readable to stderr** (interactive mode).

---

## Part 2: Low-Level Architecture Decisions

### 2.1 Framework Detection Decision Tree

```
detect.ts:detectFramework(cwd)
      │
      ├─ Scan for config files:
      │    next.config.{ts,js,mjs} → "nextjs"       (certain)
      │    svelte.config.{ts,js}   → "sveltekit"    (certain)
      │    react-router.config.ts  → "react-router" (certain)
      │    app.config.ts + @tanstack/start dep → "tanstack" (certain)
      │    (none found) ──────────────────────────────────────────────┐
      │                                                               │
      ├─ Scan package.json deps:                                      │
      │    "next" dep             → "nextjs"       (likely)           │
      │    "@sveltejs/kit" dep    → "sveltekit"    (likely)           │
      │    "react-router" dep     → "react-router" (likely)           │
      │    "@tanstack/start" dep  → "tanstack"     (likely)           │
      │    "react" dep only       → "react-spa"    (likely)           │
      │    none found             → null ─────────────────────────────┤
      │                                                               │
      └─ Result: { framework, confidence: 'certain'|'likely' }        │
                                                                      │
      If confidence = 'likely' OR null ────────────────────────────▶ │
                                                                      ▼
                                             detect-agent.ts:detectFrameworkWithAI(cwd, copilotToken)
                                                   │
                                                   ├─ No Copilot token? → null
                                                   ├─ Build project snapshot (files list, package.json, config files)
                                                   ├─ Ask Copilot model to analyze snapshot
                                                   └─ Returns { framework, confidence } or null
                                                          │
                                                          ▼
                                                 Final result or user manual select in prompts.ts
```

**Detection method values** (stored in context for reporting):

| Value | Meaning |
|-------|---------|
| `"config-file"` | Found a known config file (e.g., `next.config.ts`) |
| `"package-json"` | Found a known dependency in `package.json` |
| `"ai-agent"` | Copilot resolved ambiguity |
| `"manual"` | User selected from list |

---

### 2.2 Agent vs. Static Scaffolding Decision

```
agentExecution state enters:
        │
        ├─ guard: not('hasLLMProvider')
        │    = context.copilotToken is empty/undefined
        │    YES → immediately transition to 'scaffolding' (no agent runs)
        │
        └─ Copilot token present → invoke 'runAgent' actor
                │
                ├─ agent-runner.ts:runAuthAgent(cwd, config, progressCb)
                │    Builds system prompt (framework-aware)
                │    Tool-use loop (max 25 iterations):
                │      read_project_file  → reads user's actual source files
                │      write_project_file → writes auth integration files
                │      list_project_files → scans user's directory
                │      done              → agent signals completion
                │
                ├─ Success (filesWritten > 0)
                │    onDone → target: 'validating'  ← SKIPS scaffolding
                │    context.agentFilesWritten = N
                │
                └─ Failure (any error)
                     onError (non-retryable) → target: 'scaffolding'  ← FALLBACK
                     onError (retryable)     → target: 'awaitingRetry'
```

> **Key:** Agent **replaces** scaffolding on success. Static scaffolding is the fallback when the agent is unavailable or fails.

---

### 2.3 Credential Flow & Merging

```
Credential sources (in priority order):
  1. CLI flags:       --client-id, --client-secret, --discovery-url
  2. Interactive prompts (if user answers "yes" to credential collection)
  3. Active env store: ~/.cisco/authkit/active-env → ~/.cisco/authkit/envs/{name}.json

Merging algorithm (mergeCredentials in install.ts):
  merged.clientId       = explicit_value ?? activeEnv.clientId
  merged.clientSecret   = explicit_value ?? activeEnv.clientSecret
  merged.discoveryUrl   = explicit_value ?? activeEnv.discoveryUrl

Discovery URL resolution (substitution.ts — special Duo logic):
  1. config.credentials.discoveryUrl (explicit) → use as-is
  2. duo + non-prod → build from Duo non-prod base URL + clientId
  3. duo + prod     → build from Duo prod base URL + clientId
  4. fallback       → placeholder string for user to fill in

Final credentials → AuthConfig.credentials → buildTemplateVars() → TemplateVars

Template substitution in scaffolder.ts:
  {{CISCO_CLIENT_ID}}     → TemplateVars.CISCO_CLIENT_ID  (or placeholder)
  {{CISCO_CLIENT_SECRET}} → TemplateVars.CISCO_CLIENT_SECRET (or placeholder)
  {{CISCO_DISCOVERY_URL}} → resolved discovery URL
  ... (14 total template variables)

.env.local written only if config.credentials is present (at least one field non-empty)
.gitignore updated to include .env.local entry
```

**EnvStore persistence:**

```
~/.cisco/authkit/
├── active-env              ← plain text: name of active env
└── envs/
    ├── staging.json        ← { name, credentials, createdAt, updatedAt }
    └── production.json
```

File permissions: `0o600` (owner only). Atomic writes via tmp → rename.

---

### 2.4 Template Selection & 4-Layer Composition

```
scaffolder.ts:scaffold(config, projectInfo, cwd)
        │
        ├─ Derive integrationKey from AuthConfig:
        │    appType = 'api'                              → 'client-credentials-raw'
        │    appType = 'spa' | 'native'                   → 'oidc-client-ts'
        │    appType = 'web-app' + integration = 'saml'   → 'node-saml'
        │    appType = 'web-app' + integration = 'openid' → 'authjs'
        │
        ├─ Layer 1: templates/shared/
        │    → project root (cisco-auth.config.ts, AUTH.md, .env.example)
        │
        ├─ Layer 2: templates/frameworks/{framework}/base/src/
        │    → project srcDir (hooks.server.ts, entry.server.tsx, App.tsx, main.ts)
        │    srcDir probed from: src/, app/, (root fallback)
        │
        ├─ Layer 3a: templates/integrations/{integrationKey}/{framework}/src/
        │    → project srcDir (framework-specific auth routes + config)
        │    e.g., authjs/nextjs/src/ → app/api/auth/[...nextauth]/route.ts
        │
        └─ Layer 4: templates/integrations/{integrationKey}/shared/
             → lib/server/auth-flows/ (shared utilities)
             e.g., authjs/shared/ → cisco-provider.ts
```

**All template layer combinations:**

| Framework | Integration | Template Layers |
|-----------|-------------|-----------------|
| `nextjs` | `authjs` | shared + frameworks/nextjs + integrations/authjs/nextjs + authjs/shared |
| `sveltekit` | `authjs` | shared + frameworks/sveltekit + integrations/authjs/sveltekit + authjs/shared |
| `react-router` | `authjs` | shared + frameworks/react-router + integrations/authjs/react-router + authjs/shared |
| `tanstack` | `authjs` | shared + frameworks/tanstack + integrations/authjs/tanstack + authjs/shared |
| `react-spa` | `oidc-client-ts` | shared + frameworks/react-spa + integrations/oidc-client-ts/react-spa + oidc-client-ts/shared |
| `vanilla` | `oidc-client-ts` | shared + frameworks/vanilla + integrations/oidc-client-ts/vanilla + oidc-client-ts/shared |
| any web-app | `node-saml` | above + integrations/node-saml/shared |
| any | `client-credentials-raw` | above + integrations/client-credentials-raw/shared |

---

### 2.5 Prompting Flow & Config Construction

```
prompts.ts:runPrompts(prefill, detected)
      │
      ├─ Framework: confirmed (certain) | suggest (likely) | manual select (none)
      │
      ├─ Audience: workforce | non-workforce
      │    └─ non-workforce → skips all provider/appType prompts, derives config directly
      │
      ├─ Provider (workforce only): duo | okta
      │    └─ okta → forces appType = 'api' (skips appType prompt)
      │
      ├─ Duo Environment (duo only): non-prod | prod
      │    └─ Used to auto-derive discovery URL
      │
      ├─ App Type (duo only): web-app | spa | api | native
      │    ├─ web-app → Integration prompt (openid | saml)
      │    │    └─ saml → SAML config prompts:
      │    │              entityId, acsUrls[], defaultRelayState, sloUrl,
      │    │              nameIdFormat, appUsername
      │    ├─ native → Grant type multiselect + redirect URI prompts
      │    └─ spa/api → direct to credentials
      │
      ├─ Credentials (optional): clientId, clientSecret
      │    └─ Skipped if already in active env and user accepts
      │
      └─ Returns: AuthConfig (complete)
```

**AuthConfig → derived fields:**

| Field | Derivation |
|-------|-----------|
| `authFlow` | `api` → `client-credentials`, `spa`/`native` → `auth-code-pkce`, `web-app+saml` → `saml`, else → `auth-code-server` |
| `integrationKey` | `api` → `client-credentials-raw`, `spa`/`native` → `oidc-client-ts`, `web-app+saml` → `node-saml`, else → `authjs` |

---

### 2.6 NDJSON Event Emission Points

Every state transition in the machine triggers at least one event. Full emission sequence:

```
cli:start                         ← machine actor created
detection:start                   ← entering 'detecting'
  detection:complete              ← detectFramework actor resolves
prompting:start                   ← entering 'prompting'
  env:loaded                      ← (if active env found, mid-prompting)
  prompting:complete              ← PROMPT_DONE event sent to machine
agent:start                       ← entering 'agentExecution' with Copilot token
  agent:progress                  ← (0–N, one per Copilot tool call iteration)
  agent:complete | agent:error | agent:skipped
scaffold:start                    ← entering 'scaffolding'
  scaffold:file                   ← (one per file written)
  scaffold:complete               ← runScaffold actor resolves
validation:start                  ← entering 'validating'
  validation:complete             ← runValidation actor resolves
done                              ← machine reaches 'done' state

On retry:
  retry:prompt-shown              ← machine enters 'awaitingRetry'
  retry:confirmed | retry:reprompting | retry:cancelled ← user's choice
```

**Full event taxonomy (33 total):**

| Phase | Event | Level | Key Payload Fields |
|-------|-------|-------|--------------------|
| Init | `cli:start` | info | `cwd` |
| Init | `install:flags-validated` | success/warn | `validForNonInteractive`, `missingRequired`, `hasClientId`, `hasClientSecret` |
| Init | `install:non-interactive` | info | `framework`, `audience`, `provider`, `appType`, `duoEnvironment`, `yes` |
| Detection | `detection:start` | info | `cwd` |
| Detection | `detection:complete` | success | `framework`, `confidence`, `method` |
| Detection | `detection:failed` | error | error message |
| Prompting | `prompting:start` | info | — |
| Prompting | `prompting:complete` | success | `framework`, `appType`, `provider`, `audience` |
| Prompting | `env:loaded` | info | `name` (active env used) |
| Agent | `agent:start` | info | `framework` |
| Agent | `agent:progress` | info | `message` (spinner update) |
| Agent | `agent:complete` | success | `filesWritten` |
| Agent | `agent:error` | error | error message |
| Agent | `agent:skipped` | info | `reason` |
| Scaffolding | `scaffold:start` | info | `framework` |
| Scaffolding | `scaffold:file` | info | `filename` (per-file) |
| Scaffolding | `scaffold:complete` | success | `framework` |
| Validation | `validation:start` | info | `framework` |
| Validation | `validation:complete` | success | `framework`, `warnings` |
| Retry | `retry:prompt-shown` | warn | `failedState`, `retryCount` |
| Retry | `retry:confirmed` | info | `failedState`, `auto`, `reason` |
| Retry | `retry:reprompting` | info | `failedState` |
| Retry | `retry:cancelled` | info | `failedState` |
| Env | `env:added` | info | `name` |
| Env | `env:switched` | info | `name` |
| Env | `env:list` | info | `active`, list of envs |
| Env | `env:removed` | info | `name` |
| Terminal | `done` | success | `framework` |
| Terminal | `error` | error | `stage`, `message` |

---

### 2.7 Error Handling & Retry Logic

```
Any state can fail → machine enters 'awaitingRetry'

Retry state:
  context.retryCount++ (max 3)
  context.failedState = 'detecting' | 'scaffolding' | etc.

  Guard: canRetry = retryCount < 3

  User sees 3 options:
  ├─ RETRY              → re-enter same failed state (same config)
  ├─ RETRY_WITH_REPROMPT → go back to 'prompting' (change config)
  └─ CANCEL             → transition to error terminal state

Retryable errors (isRetryable guard):
  error.retryable === true → awaitingRetry
  else                     → direct to 'scaffolding' fallback or terminal error

Agent-specific:
  Agent error (non-retryable) → always falls through to scaffolding
  Agent error (retryable)     → awaitingRetry (user can retry or reprompt)
```

---

### 2.8 Supported Frameworks & Their Unique Paths

| Framework | Type | Auth Strategy | Requires `CLIENT_SECRET` | Integration |
|-----------|------|---------------|--------------------------|-------------|
| `nextjs` | SSR meta-framework | Auth.js | Yes | `authjs` |
| `sveltekit` | SSR meta-framework | Auth.js | Yes | `authjs` |
| `react-router` | SSR meta-framework | Auth.js | Yes | `authjs` |
| `tanstack` | SSR meta-framework | Auth.js | Yes | `authjs` |
| `react-spa` | Client-side SPA | PKCE via `oidc-client-ts` | No | `oidc-client-ts` |
| `vanilla` | Client-side TS/JS | PKCE via `oidc-client-ts` | No | `oidc-client-ts` |

**Auth.js SSR frameworks:** Sensitive secrets stay server-side only. Routes: `/auth/signin`, `/auth/callback`, `/auth/signout`. Auth guards protect server endpoints.

**OIDC Client SPA frameworks:** Public client flow (PKCE). No secrets required in client. Client-side auth wrappers + hooks.

**SAML** (any web-app framework): SP metadata, Entity ID, ACS endpoints. Assertion consumer & single logout. Attribute mappings.

**Client Credentials** (API / machine-to-machine): No user login — direct service auth. Credentials flow for Okta/Duo.

---

### 2.9 Core Module (`@cisco/authkit-core`)

Separate package that generated templates import as a dependency:

```
SessionManager (class)
  parseSession(request)       → CiscoSession | null  (JWT claims from cookie)
  isExpired(session)          → boolean
  (refresh — Phase 2 placeholder)

createOIDCConfig(options)     → OIDCConfig
  Derives issuer from discoveryUrl
  Maps client_id, client_secret, redirect_uri, scopes

PKCE Utilities:
  generateCodeVerifier()      → random 128-char base64url string
  generateCodeChallenge(v)    → SHA-256 base64url hash
  generateState()             → random nonce for CSRF protection

Error Hierarchy:
  CiscoAuthError (base)
    └─ CiscoSessionError (session-specific failures)
```

---

## Summary: Decision Points at a Glance

| Decision | Source File | Key Logic |
|----------|-------------|-----------|
| Which framework? | `detect.ts` → `detect-agent.ts` | Config files → deps → Copilot → manual |
| Run Copilot agent? | `machine/install-machine.ts` | `copilotToken` present? |
| Which integration? | `types.ts:deriveIntegrationKey` | `appType` + `integration` choice |
| Which templates? | `scaffolder.ts` | `framework` + `integrationKey` → 4-layer composition |
| Credential source? | `commands/install.ts:mergeCredentials` | CLI flag > prompt > active env |
| Discovery URL? | `substitution.ts` | Explicit > Duo-derived > placeholder |
| `.env.local` written? | `scaffolder.ts` | Only if `credentials` present |
| Output format? | `streaming/ndjson-emitter.ts` | `--json` flag or non-TTY pipe |
| Retry or fail? | `machine/install-machine.ts` guards | `isRetryable` + `canRetry` (max 3) |

---

## CLI Commands Reference

```bash
# Main install flow
bunx create-cisco-authn install [flags]

  --framework   nextjs | sveltekit | react-router | tanstack | react-spa | vanilla
  --client-id   <id>
  --client-secret <secret>
  --discovery-url <url>
  --audience    workforce | non-workforce
  --provider    duo | okta | non-workforce
  --app-type    web-app | spa | api | native
  --duo-env     non-prod | prod
  --yes | -y    skip confirmation prompts
  --json        emit NDJSON to stdout (auto on non-TTY)

# Credential environment management
bunx create-cisco-authn env add [name]       # Create named credential set
bunx create-cisco-authn env switch <name>    # Set active environment
bunx create-cisco-authn env list             # Show all environments
bunx create-cisco-authn env remove <name>    # Delete environment
```

## Source File Map

```
packages/
├── cli/src/
│   ├── index.ts                        CLI entry, yargs command registration
│   ├── types.ts                        AuthConfig, Framework, AuthFlow, TemplateVars
│   ├── detect.ts                       Static framework detection
│   ├── detect-agent.ts                 Copilot AI framework detection fallback
│   ├── agent-runner.ts                 Copilot auth scaffolding agent
│   ├── scaffolder.ts                   4-layer static template writer
│   ├── prompts.ts                      Interactive prompt flow (@clack/prompts)
│   ├── substitution.ts                 AuthConfig → TemplateVars builder
│   ├── machine/
│   │   ├── install-machine.ts          XState machine (state orchestration)
│   │   ├── install-machine.types.ts    Machine context & event types
│   │   └── guards.ts                   hasApiKey, canRetry, hasCredentials, isRetryable
│   ├── commands/
│   │   ├── install.ts                  Actor implementations + mergeCredentials
│   │   └── env/
│   │       ├── add.ts                  Create credential environment
│   │       ├── switch.ts               Set active environment
│   │       ├── list.ts                 List all environments
│   │       └── remove.ts               Delete environment
│   ├── lib/
│   │   ├── framework-config.ts         Framework metadata registry
│   │   ├── env-store.ts                ~/.cisco/authkit/envs/ persistence
│   │   └── credential-store.ts         .env.local + .gitignore writer
│   ├── streaming/
│   │   ├── event-types.ts              NDJSON event schemas (Zod)
│   │   └── ndjson-emitter.ts           NDJSONEmitter class + secret redaction
│   └── utils/
│       ├── output.ts                   Dual-mode human/JSON output
│       └── redact.ts                   Secret masking for logs
├── core/src/
│   ├── index.ts                        Public API exports
│   ├── session/
│   │   ├── session-manager.ts          JWT parsing, expiry checks
│   │   └── session-types.ts            CiscoSession, CiscoUser, TokenSet
│   ├── oidc/
│   │   ├── oidc-config.ts              createOIDCConfig factory
│   │   └── pkce-utils.ts               PKCE helpers
│   └── errors/
│       └── auth-errors.ts              CiscoAuthError, CiscoSessionError
└── templates/
    ├── shared/                         Common files across all frameworks
    ├── frameworks/
    │   ├── nextjs/base/src/
    │   ├── sveltekit/base/src/
    │   ├── react-router/base/src/
    │   ├── tanstack/base/src/
    │   ├── react-spa/base/src/
    │   └── vanilla/base/src/
    └── integrations/
        ├── authjs/{nextjs,sveltekit,react-router,tanstack}/src/
        ├── authjs/shared/
        ├── oidc-client-ts/{react-spa,vanilla}/src/
        ├── oidc-client-ts/shared/
        ├── node-saml/shared/
        └── client-credentials-raw/shared/
```
