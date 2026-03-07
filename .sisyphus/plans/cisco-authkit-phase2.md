# cisco-authkit Phase 2: Framework Templates + Architecture Hardening

## TL;DR

> **Quick Summary**: Deliver complete auth integration templates for all 6 frameworks (React Router v7, TanStack Start, React SPA, Vanilla JS/TS — the 4 Phase 1 stubs — plus harden the existing SvelteKit and Next.js templates), and upgrade the CLI architecture with three battle-tested patterns from WorkOS CLI: the `FrameworkConfig` declarative interface, dual human/JSON output modes, and security-first credential handling. Phase 2 does NOT include XState machine or NDJSON streaming — those are Phase 3 scope.
>
> **Deliverables**:
> - Complete integration templates for all 6 frameworks (auth.ts + routes + middleware per framework)
> - `FrameworkConfig` interface + per-framework `integrations/{name}/index.ts` configs (eliminates all `if (framework === ...)` branching)
> - `utils/output.ts` — dual output mode (human TTY + JSON) with auto-detection
> - `lib/credential-store.ts` + `utils/redact.ts` — masked input, log redaction, auto-.gitignore `.env.local`
> - `bun test` at ≥120 tests passing (up from 105)
>
> **Estimated Effort**: 10–12 days
> **Parallel Execution**: YES — 4 waves
> **Critical Path**: Task 1 (FrameworkConfig) → Task 2 (integration templates) → Task 5 (output modes) → Task 8 (credentials) → FINAL

---

## Context

### Phase 1 Outcome
Phase 1 delivered a fully functional CLI with:
- 6-framework detection system (`DetectionResult` with confidence + signal)
- AI-powered fallback detection via Anthropic Haiku-4.5 (`detect-agent.ts`)
- Complete SvelteKit integration (Auth.js OIDC, `hooks.server.ts`, auth routes)
- 105 passing tests across detect, scaffolder, substitution suites

### Phase 2 Drivers
1. **4 frameworks have stub templates** — react-router, tanstack, react-spa, vanilla all have `.gitkeep` placeholders. Phase 2 delivers real templates.
2. **WorkOS CLI research** (March 2026) identified 5 patterns worth adopting. Phase 2 implements the top 3 (highest ROI, lowest risk):
   - **Pattern #2: FrameworkConfig interface** — 1–2 days, eliminates branching, critical for scaling to 6 frameworks
   - **Pattern #3: Dual output modes** — 3–4 days, CI/agent-readiness from day 1
   - **Pattern #4: Security-first credential handling** — 2–3 days, critical for trust
3. **Pattern #1 (XState)** and **Pattern #5 (NDJSON streaming)** deferred to Phase 3 — high value but non-blocking for template delivery.

### WorkOS Patterns NOT Adopted
| Pattern | Reason Deferred |
|---------|----------------|
| XState state machine | Phase 3 — linear flow is fine for v1 |
| NDJSON streaming | Phase 3 — depends on dual output mode (Phase 2) |
| Multi-language support (Python, Go, etc.) | Out of scope — Cisco is JS-only |
| AI agent code generation (Claude writes code) | Out of scope — we use static templates |
| System keyring storage | Phase 3 — file-based `.env.local` is sufficient for v1 |

---

## Explicit Constraints (Carry-Forward from Phase 1)

- **No hardcoded credentials** in any template or generated source file
- **No template engine** (Handlebars, EJS, Mustache) — static files + `String.replace()`
- **No `@cisco/authkit-core` extraction** — templates contain inline auth logic; extraction is Phase 3
- **No insecure cookie defaults** — `httpOnly: true`, `secure: import.meta.env.PROD`, `sameSite: 'strict'`
- **Auth libraries only** — no hand-rolled OIDC/SAML; use Auth.js (SSR) or oidc-client-ts (SPA)
- **No `as any`, `@ts-ignore`** in any source file
- **React SPA** uses `oidc-client-ts` with PKCE — entirely client-side (no API key needed)
- **React Router v7 + TanStack Start** assume SSR deployment — use Auth.js (same as Next.js, SvelteKit)

---

## New Constraints (Phase 2)

- **`FrameworkConfig` is the single integration contract** — no code outside `integrations/{name}/index.ts` may branch on `framework === 'x'`
- **Dual output mode is additive** — existing human-readable output must be preserved; JSON mode is layered on top
- **Credential masking applies to all prompts** — switch from `p.text()` to `p.password()` for any sensitive input
- **`.env.local` not `.env`** — generated env file is `.env.local` (matches WorkOS pattern, matches Next.js convention, less likely to be committed)
- **Auto-gitignore** — scaffolder must add `.env.local` to `.gitignore` if not already present
- **Log redaction** — any debug/verbose output must run through `redact()` before printing

---

## Work Objectives

### Core Objective
A Cisco developer running `npx create-cisco-authkit` for any of the 6 supported frameworks gets a complete, working auth integration — not a stub. All templates use hardened libraries, follow cookie security rules, and never expose credentials.

### Concrete Deliverables

1. **`packages/cli/src/lib/framework-config.ts`** — `FrameworkConfig` interface + registry loader
2. **`packages/cli/src/integrations/{name}/index.ts`** — one config file per framework (6 total)
3. **`packages/cli/templates/integrations/authjs/react-router/src/`** — React Router auth routes + loader
4. **`packages/cli/templates/integrations/authjs/tanstack/src/`** — TanStack Start auth routes
5. **`packages/cli/templates/integrations/oidc-client-ts/react-spa/src/`** — React SPA PKCE client
6. **`packages/cli/templates/integrations/oidc-client-ts/vanilla/src/`** — Vanilla JS PKCE client
7. **`packages/cli/src/utils/output.ts`** — `resolveOutputMode()`, `log()`, `logJson()` helpers
8. **`packages/cli/src/lib/credential-store.ts`** — `.env.local` writer + auto-gitignore
9. **`packages/cli/src/utils/redact.ts`** — credential redaction for logs
10. **Updated `packages/cli/src/prompts.ts`** — use `p.password()` for CLIENT_SECRET
11. **Updated `packages/cli/src/scaffolder.ts`** — write `.env.local`, auto-gitignore, use FrameworkConfig
12. **Updated tests** — ≥120 tests passing

### Definition of Done
- [x] `bun test` passes ≥120 tests, 0 fail
- [x] `create-cisco-authkit install | jq` works (JSON output parseable)
- [x] `grep -r 'if.*framework.*===' packages/cli/src/` returns 0 results (no branching)
- [x] `grep -rn 'CLIENT_SECRET' packages/cli/src/` shows only masked/redacted references
- [x] Running CLI end-to-end for all 6 frameworks generates valid project structure
- [x] Generated `.env.local` appears in target project's `.gitignore`

---

## Architecture: FrameworkConfig Pattern

Each framework becomes a self-contained config + run function. Zero branching in core scaffolder.

```typescript
// packages/cli/src/lib/framework-config.ts

export interface FrameworkEnvVar {
  key: string;            // e.g. 'AUTH_SECRET'
  description: string;    // human-readable hint
  required: boolean;
  isSecret: boolean;      // masked in prompts, redacted in logs
  defaultValue?: string;  // placeholder if not provided
}

export interface FrameworkConfig {
  metadata: {
    name: string;                    // 'React Router v7'
    framework: Framework;            // 'react-router'
    integration: 'authjs' | 'oidc-client-ts';
    docsUrl: string;
    srcDir: string;                  // 'app/' or 'src/'
  };
  detection: {
    packageName: string;             // 'react-router'
    configFile?: string;             // 'react-router.config.ts'
  };
  environment: {
    requiresServerSecret: boolean;   // false for SPA
    envVars: FrameworkEnvVar[];
  };
  ui: {
    successMessage: string;
    nextSteps: string[];
  };
}

// Registry: auto-discover from integrations/*/index.ts
export function loadFrameworkConfigs(): Map<Framework, FrameworkConfig> { ... }
```

### Per-Framework Config Location
```
packages/cli/src/integrations/
├── sveltekit/index.ts     [CREATE] — wrap existing template
├── nextjs/index.ts        [CREATE] — wrap existing template
├── react-router/index.ts  [CREATE]
├── tanstack/index.ts      [CREATE]
├── react-spa/index.ts     [CREATE]
└── vanilla/index.ts       [CREATE]
```

---

## Architecture: Integration Templates

### SSR Frameworks (Auth.js) — react-router, tanstack
Auth.js supports React Router v7 and TanStack Start via the same `@auth/core` primitives. Templates follow the same pattern as SvelteKit but use framework-specific route conventions.

**React Router v7 (SSR)**:
```
templates/integrations/authjs/react-router/src/
├── auth.server.ts          — Auth.js config (OIDC provider, session cookie, callbacks)
├── routes/
│   ├── auth.callback.tsx   — /auth/callback route handler (loader only)
│   ├── auth.logout.tsx     — /auth/logout route handler
│   └── auth.login.tsx      — /auth/login redirect route
└── middleware/
    └── auth-guard.ts       — requireAuth() helper using getSession()
```

**TanStack Start (SSR)**:
```
templates/integrations/authjs/tanstack/src/
├── auth.server.ts          — Auth.js config
├── routes/
│   ├── _auth.callback.tsx  — Vinxi file-based route
│   ├── _auth.logout.tsx
│   └── _auth.login.tsx
└── middleware/
    └── auth-guard.ts
```

### Client-Side Frameworks (oidc-client-ts) — react-spa, vanilla
No server component. PKCE flow entirely in browser. No `CLIENT_SECRET` ever needed.

**React SPA**:
```
templates/integrations/oidc-client-ts/react-spa/src/
├── auth/
│   ├── oidc-config.ts      — UserManager config (PKCE, discovery URL, redirect URI)
│   ├── AuthProvider.tsx    — React context wrapping UserManager
│   ├── useAuth.ts          — hook: { user, login, logout, isLoading }
│   └── AuthCallback.tsx    — handles the redirect back from IdP
└── components/
    └── ProtectedRoute.tsx  — wraps routes, redirects to login if no session
```

**Vanilla JS/TS**:
```
templates/integrations/oidc-client-ts/vanilla/src/
├── auth/
│   ├── oidc-config.ts      — UserManager config
│   ├── auth-client.ts      — login(), logout(), getUser(), handleCallback()
│   └── auth-guard.ts       — requireAuth() for use in page scripts
└── pages/
    └── callback.ts         — inline callback handler for SPA redirect
```

---

## Architecture: Dual Output Modes

```typescript
// packages/cli/src/utils/output.ts

export type OutputMode = 'human' | 'json';

export function resolveOutputMode(jsonFlag?: boolean): OutputMode {
  if (jsonFlag) return 'json';
  if (!process.stdout.isTTY) return 'json';        // CI auto-detection
  if (process.env.CISCO_NO_PROMPT === '1') return 'json';
  return 'human';
}

// Replace all console.log() calls with these:
export function log(msg: string): void { ... }     // human: chalk, json: stderr only
export function logJson(event: OutputEvent): void { // json: stdout NDJSON
  if (isJsonMode()) process.stdout.write(JSON.stringify(event) + '\n');
}
export function logError(msg: string, err?: Error): void { ... } // always stderr

export interface OutputEvent {
  type: 'detection' | 'scaffold' | 'validation' | 'complete' | 'error';
  data: Record<string, unknown>;
  timestamp: string;
}
```

---

## Execution Strategy

### Parallel Execution Waves

```
Wave 1 (Start Immediately — interfaces + config, 2 parallel):
├── Task 1: FrameworkConfig interface + registry + per-framework configs (6 configs) [unspecified-high]
└── Task 2: React Router + TanStack Auth.js templates [unspecified-high]

Wave 2 (After Wave 1 — client-side templates + output modes, 2 parallel):
├── Task 3: React SPA + Vanilla oidc-client-ts templates [unspecified-high]
└── Task 4: Dual output modes (utils/output.ts + replace console.log calls) [unspecified-high]

Wave 3 (After Wave 2 — security + scaffolder wiring, 2 parallel):
├── Task 5: Security-first credentials (credential-store, redact, p.password, auto-gitignore) [unspecified-high]
└── Task 6: Scaffolder updates (use FrameworkConfig, write .env.local, auto-gitignore) [unspecified-high]

Wave 4 (After Wave 3 — tests + QA, 2 parallel):
├── Task 7: New tests for all 4 framework templates + output modes + credential handling [unspecified-high]
└── Task 8: E2E smoke test for all 6 frameworks (generate project, validate files exist) [unspecified-high]

Wave FINAL (After ALL tasks):
└── Task F1: Full test suite + lsp_diagnostics audit [unspecified-high]

Critical Path: T1 → T2 → T3 → T5 → T6 → T7 → FINAL
Parallel Speedup: ~50% faster than sequential
```

### Dependency Matrix

| Task | Blocked By | Blocks |
|------|-----------|--------|
| 1 | — | 2, 3, 6 |
| 2 | 1 | 7, 8 |
| 3 | 1 | 7, 8 |
| 4 | — | 6, 7 |
| 5 | — | 6, 7 |
| 6 | 1, 4, 5 | 8 |
| 7 | 2, 3, 4, 5 | F1 |
| 8 | 2, 3, 6 | F1 |

---

## TODOs

 [x] 1. FrameworkConfig Interface + Registry + Per-Framework Configs

  **What to do**:
  - Create `packages/cli/src/lib/framework-config.ts` with the `FrameworkConfig` interface and `loadFrameworkConfigs()` registry function
  - Create `packages/cli/src/integrations/{name}/index.ts` for all 6 frameworks:
    - `sveltekit/index.ts` — wraps existing templates, integration: 'authjs', srcDir: 'src/routes'
    - `nextjs/index.ts` — integration: 'authjs', srcDir: 'src/app' or 'src/pages'
    - `react-router/index.ts` — integration: 'authjs', srcDir: 'app/'
    - `tanstack/index.ts` — integration: 'authjs', srcDir: 'app/'
    - `react-spa/index.ts` — integration: 'oidc-client-ts', requiresServerSecret: false, srcDir: 'src/'
    - `vanilla/index.ts` — integration: 'oidc-client-ts', requiresServerSecret: false, srcDir: 'src/'
  - Each config must export `envVars: FrameworkEnvVar[]` with all required env keys
  - Remove all `if (framework === 'x')` branching from `scaffolder.ts` and `prompts.ts` — replace with config lookups

  **Must NOT do**:
  - Do NOT add runtime deps — `framework-config.ts` is a pure TypeScript module
  - Do NOT duplicate env var definitions — each framework config is the single source of truth for its vars
  - Do NOT add `as any` casts

  **Acceptance Criteria**:
  - [x] `grep -r "framework === " packages/cli/src/` returns 0 results
  - [x] `loadFrameworkConfigs()` returns a `Map` with all 6 framework keys
  - [x] `bun x tsc --noEmit` on all new files passes with 0 errors

---

 [x] 2. React Router v7 + TanStack Start Auth.js Templates

  **What to do**:
  - Implement `packages/cli/templates/integrations/authjs/react-router/src/`:
    - `auth.server.ts` — `export const { handlers, auth, signIn, signOut } = NextAuth({ providers: [cisco] })`
    - `routes/auth.callback.tsx` — React Router v7 loader that calls `handlers.GET`
    - `routes/auth.logout.tsx` — loader that calls `signOut()` + redirect
    - `routes/auth.login.tsx` — loader that calls `signIn()` + redirect to IdP
    - `middleware/auth-guard.ts` — `requireAuth(request)` using `auth()`; throws redirect to /auth/login if no session
  - Implement `packages/cli/templates/integrations/authjs/tanstack/src/`:
    - Same auth.server.ts pattern
    - Routes follow TanStack Start file-based naming: `_auth.callback.tsx`, `_auth.logout.tsx`
    - Use `createServerFn()` for server-side auth checks

  **CRITICAL**:
  - Auth.js provider config: use Cisco OIDC (`issuer: process.env.CISCO_DISCOVERY_URL`) NOT `Credentials` provider
  - Session cookie: `httpOnly: true`, `secure: process.env.NODE_ENV === 'production'`, `sameSite: 'strict'`
  - All env var refs use `{{VARIABLE}}` placeholders — no hardcoded values
  - Use `@auth/core` NOT `next-auth` for React Router (next-auth is Next.js specific)

  **Acceptance Criteria**:
  - [x] No `Credentials` provider in any auth.server.ts template
  - [x] Cookie config has `httpOnly`, `secure`, `sameSite` set correctly
  - [x] `grep -rn 'CLIENT_SECRET\s*=' templates/integrations/authjs/react-router` shows only `{{CISCO_CLIENT_SECRET}}`
  - [x] `grep -rn 'CLIENT_SECRET\s*=' templates/integrations/authjs/tanstack` shows only `{{CISCO_CLIENT_SECRET}}`

---

 [x] 3. React SPA + Vanilla JS/TS oidc-client-ts Templates

  **What to do**:
  - Implement `packages/cli/templates/integrations/oidc-client-ts/react-spa/src/`:
    - `auth/oidc-config.ts` — `UserManager` config with `response_type: 'code'`, `scope: 'openid profile email'`, redirect_uri from `{{CISCO_CALLBACK_PATH}}`
    - `auth/AuthProvider.tsx` — React context, exposes `{ user, login, logout, isLoading }`
    - `auth/useAuth.ts` — `useContext(AuthContext)` hook with guard
    - `auth/AuthCallback.tsx` — `userManager.signinRedirectCallback()` on mount, redirect to `/`
    - `components/ProtectedRoute.tsx` — checks auth, redirects to login if null
  - Implement `packages/cli/templates/integrations/oidc-client-ts/vanilla/src/`:
    - `auth/oidc-config.ts` — same UserManager config
    - `auth/auth-client.ts` — `login()`, `logout()`, `getUser()`, `handleCallback()`
    - `pages/callback.ts` — calls `handleCallback()` on DOMContentLoaded

  **CRITICAL**:
  - NO `CLIENT_SECRET` in any SPA template — PKCE is public client, secret is never used
  - UserManager must use `automaticSilentRenew: true` for token refresh
  - Discovery URL via `{{CISCO_DISCOVERY_URL}}` placeholder only

  **Acceptance Criteria**:
  - [x] `grep -rn 'CLIENT_SECRET' templates/integrations/oidc-client-ts/` returns 0 results
  - [x] `UserManager` config includes `response_type: 'code'` and `automaticSilentRenew: true`
  - [x] `ProtectedRoute.tsx` handles loading state (no flash of unauthenticated content)

---

 [x] 4. Dual Output Modes (utils/output.ts)

  **What to do**:
  - Create `packages/cli/src/utils/output.ts`:
    - `resolveOutputMode(jsonFlag?: boolean): OutputMode` — checks flag, TTY, `CISCO_NO_PROMPT` env var
    - `log(msg: string): void` — human: prints with chalk; JSON mode: noop (no leakage to stdout)
    - `logJson(event: OutputEvent): void` — JSON mode only: `process.stdout.write(JSON.stringify(event) + '\n')`
    - `logError(msg: string, err?: Error): void` — always stderr, always human-readable
    - `isJsonMode(): boolean` — singleton after first call
  - Define `OutputEvent` type with discriminated union: `type: 'detection' | 'scaffold' | 'validation' | 'complete' | 'error'`
  - Replace all `console.log()` calls in `index.ts`, `prompts.ts`, `scaffolder.ts` with `log()` / `logJson()`
  - Add `--json` flag to CLI entry point (`index.ts`) — passes down to `resolveOutputMode`
  - Add `CISCO_NO_PROMPT` env var support

  **Must NOT do**:
  - Do NOT break existing human-readable output — `log()` must preserve all current messaging in TTY mode
  - Do NOT emit JSON to stderr — always stdout for structured events
  - Do NOT emit human text to stdout in JSON mode

  **Acceptance Criteria**:
  - [x] `echo '{}' | create-cisco-authkit install` auto-detects non-TTY → JSON mode
  - [x] `create-cisco-authkit install --json` explicitly enables JSON mode
  - [x] All `OutputEvent` objects are valid JSON (test with `| jq`)
  - [x] `bun x tsc --noEmit` passes on output.ts

---

 [x] 5. Security-First Credential Handling

  **What to do**:
  - Create `packages/cli/src/utils/redact.ts`:
    - `redact(value: string): string` — replaces known secret patterns with `***REDACTED***`
    - `redactObj(obj: Record<string, unknown>): Record<string, unknown>` — deep redacts any object before logging
    - Patterns to redact: `CISCO_CLIENT_SECRET`, `AUTH_SECRET`, any value >20 chars that looks like a token
  - Create `packages/cli/src/lib/credential-store.ts`:
    - `writeEnvLocal(dir: string, vars: Record<string, string>): void` — writes `.env.local` (not `.env`)
    - `ensureGitignore(dir: string, entries: string[]): void` — appends missing entries to `.gitignore`
    - On write: always calls `ensureGitignore(dir, ['.env.local'])` immediately after writing
  - Update `packages/cli/src/prompts.ts`:
    - Change `p.text({ message: 'CLIENT_SECRET:' })` → `p.password({ message: 'CLIENT_SECRET (masked):' })`
    - Any prompt for a value marked `isSecret: true` in `FrameworkEnvVar` must use `p.password()`
  - Audit `packages/cli/src/scaffolder.ts`: ensure `writeEnvLocal` is called instead of any direct `.env` write

  **Must NOT do**:
  - Do NOT store credentials in memory longer than needed — pass directly to `writeEnvLocal` and null the reference
  - Do NOT log unredacted secrets at any verbosity level
  - Do NOT write `.env` — only `.env.local`

  **Acceptance Criteria**:
  - [x] `grep -rn 'p\.text.*SECRET' packages/cli/src/prompts.ts` returns 0 results
  - [x] Generated project always has `.env.local` in `.gitignore` after scaffolding
  - [x] `grep -rn 'console\.log.*SECRET' packages/cli/src/` returns 0 results
  - [x] `writeEnvLocal` unit test: writes correct file + verifies gitignore entry added

---

 [x] 6. Scaffolder Updates (FrameworkConfig integration)

  **What to do**:
  - Update `packages/cli/src/scaffolder.ts`:
    - Import `loadFrameworkConfigs()` and look up the active framework's `FrameworkConfig`
    - Replace hardcoded template path logic with `config.metadata.srcDir` from `FrameworkConfig`
    - Replace `.env` write with `writeEnvLocal()` from `credential-store.ts`
    - After scaffold, call `ensureGitignore(destDir, ['.env.local'])` automatically
    - Pass `OutputEvent`s to `logJson()` at each major step: `detection`, `scaffold`, `validation`, `complete`
  - Remove `resolveTemplatePaths()` branching — each framework's `FrameworkConfig` carries its own template paths

  **Must NOT do**:
  - Do NOT break existing SvelteKit scaffold path — it must still work identically
  - Do NOT add new `if (framework === ...)` branches — use config lookup exclusively

  **Acceptance Criteria**:
  - [x] `grep -r "framework === " packages/cli/src/scaffolder.ts` returns 0 results
  - [x] SvelteKit end-to-end still generates identical file structure as Phase 1
  - [x] `.env.local` generated (not `.env`) and appears in target `.gitignore`

---

 [x] 7. Tests for Phase 2 Features

  **What to do**:
  - Add `packages/cli/tests/framework-config.test.ts`:
    - `loadFrameworkConfigs()` returns Map with 6 keys
    - Each config has required fields (metadata, detection, environment, ui)
    - SPA configs have `requiresServerSecret: false`
    - SSR configs have `requiresServerSecret: true`
  - Add `packages/cli/tests/output.test.ts`:
    - `resolveOutputMode()` returns `'json'` when `isTTY` is false
    - `resolveOutputMode(true)` returns `'json'`
    - `resolveOutputMode()` with `CISCO_NO_PROMPT=1` returns `'json'`
    - `logJson()` writes valid JSON to stdout
  - Add `packages/cli/tests/credential-store.test.ts`:
    - `writeEnvLocal()` creates `.env.local` with correct content
    - `ensureGitignore()` appends entry if missing, idempotent if already present
    - `redact()` masks CLIENT_SECRET values
  - Expand `packages/cli/tests/scaffolder.test.ts`:
    - Test scaffold for each of the 4 new frameworks (react-router, tanstack, react-spa, vanilla)
    - Each test: verify expected files exist in output directory
    - Verify `.env.local` created, not `.env`
    - Verify `.gitignore` contains `.env.local`

  **Acceptance Criteria**:
  - [x] `bun test` passes ≥120 tests, 0 fail
  - [x] New tests cover all 4 new frameworks in scaffolder suite
  - [x] Output mode + credential tests achieve ≥90% branch coverage of their modules

---

 [x] 8. E2E Smoke Test (All 6 Frameworks)

  **What to do**:
  - Script: `packages/cli/tests/e2e-smoke.ts` — runnable with `bun packages/cli/tests/e2e-smoke.ts`
  - For each of 6 frameworks, scaffold into a temp directory and assert:
    - Key integration files exist (auth.server.ts or oidc-config.ts)
    - `.env.local` exists with correct `{{VARIABLE}}` substitutions applied
    - `.gitignore` contains `.env.local`
    - No `{{VARIABLE}}` tokens remain in any generated file (full substitution verification)
  - The script should print a summary table: framework | status | files generated | time

  **Acceptance Criteria**:
  - [x] Smoke test exits 0 for all 6 frameworks
  - [x] No unsubstituted `{{VAR}}` tokens in any generated file
  - [x] `.env.local` never contains literal `{{` characters

---

## Verification Strategy

> **ZERO HUMAN INTERVENTION** — ALL verification is agent-executed.

| Check | Command | Pass Criteria |
|-------|---------|--------------|
| TypeScript | `bun x tsc --noEmit` | 0 errors |
| Tests | `bun test` | ≥120 pass, 0 fail |
| No branching | `grep -r "framework === " packages/cli/src/` | 0 results |
| No `.env` writes | `grep -rn "writeFile.*\.env'" packages/cli/src/` | 0 results |
| No secrets in logs | `grep -rn "console\.log.*SECRET" packages/cli/src/` | 0 results |
| JSON parseable | `create-cisco-authkit install --json \| jq` | exit 0 |
| E2E smoke | `bun packages/cli/tests/e2e-smoke.ts` | exit 0 |

---

## Risk Register

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|-----------|
| Auth.js API differences between React Router v7 and Next.js | Medium | High | Use `@auth/core` (framework-agnostic) not `next-auth` |
| oidc-client-ts UserManager config breaks at runtime | Medium | High | Test against actual Cisco IdP in QA |
| FrameworkConfig refactor breaks SvelteKit scaffold | Low | High | SvelteKit E2E test must run before + after refactor |
| JSON mode breaks clack prompts (prompts write to stdout) | Medium | Medium | Detect JSON mode early, skip clack entirely in JSON mode |
| .gitignore append creates duplicates | Low | Low | `ensureGitignore` checks before appending (idempotent) |

---

## Phase 3 Preview (Not In Scope)

Phase 3 will add:
- **XState machine** for install flow (pause/resume, error recovery, state visualization)
- **NDJSON streaming** (depends on dual output mode from Phase 2)
- **`@cisco/authkit-core` extraction** — shared runtime library for session management
- **System keyring credential storage** (`@napi-rs/keyring` + file fallback)
- **`workos login`-style OAuth device flow** for CLI authentication (if needed for Cisco APIs)
- **Next.js template hardening** — full App Router + Pages Router support

---

*Plan authored: March 2026 | Based on Phase 1 outcomes + WorkOS CLI research (WORKOS_ANALYSIS.md, IMPLEMENTATION_GUIDE.md)*
