# cisco-authkit Phase 3: State Machine, Streaming, Core Package & Environment Management

## TL;DR

> **Quick Summary**: Phase 3 adopts the remaining WorkOS patterns deferred from Phase 2 — XState v5 state machine, NDJSON streaming, and multi-environment credential management — while delivering the most strategically important new capability: extracting `@cisco/authkit-core` as a private npm package published to JFrog Artifactory (repo-art.cisco.com). The CLI grows from a single-command scaffold tool into a mature developer platform with typed event streams, resilient error recovery, and environment switching for dev/staging/prod workflows.
>
> **Deliverables**:
> - **XState v5 install machine** — replaces linear async/await with a typed state machine; error recovery, retry, and progress events are first-class
> - **NDJSON event streaming** — every state transition emits a typed JSON event on stdout; CI/CD pipelines and Slack bots can consume the stream in real time
> - **`@cisco/authkit-core` package** — shared OIDC/session runtime extracted from inline templates; published to Cisco Artifactory; generated projects depend on it via scoped `.npmrc`
> - **`env` subcommand** (`env add`, `env switch`, `env list`, `env remove`) — global credential store at `~/.cisco/authkit/envs/`; eliminates re-entering credentials across runs
> - **Scoped `.npmrc` generation** — scaffolder writes `.npmrc` with `@cisco:registry` pointing at Artifactory + `AUTH_TOKEN` placeholder; added to `.gitignore`
> - **155 → ≥200 tests passing**, TSC clean, full E2E smoke
>
> **Estimated Effort**: 12–15 days
> **Parallel Execution**: YES — 5 waves
> **Critical Path**: Task 1 (XState machine) → Task 2 (NDJSON streaming) → Task 5 (env subcommand) → FINAL

---

## Context

### Phase 2 Outcome (Locked & Verified)
Phase 2 delivered:
- **FrameworkConfig** pattern: registry of 6 frameworks, zero `if (framework ===)` branching
- **Dual output modes**: auto-detection (TTY vs non-TTY), `--json` flag for CI
- **Security-first credential handling**: masked input, log redaction, auto-`.gitignore` `.env.local`
- **Complete templates**: 6 frameworks × 3–5 files each (auth routes, middleware, provider config)
- **155 passing tests**, 0 failures, TSC clean, E2E smoke 6/6 PASS

### What Phase 3 Adds (WorkOS Pattern Gaps)

| Pattern | WorkOS Has It | Cisco Phase 2 | Phase 3 Status |
|---------|--------------|---------------|----------------|
| XState state machine | ✅ XState v5, actor model | ❌ Linear async/await | ✅ **THIS PHASE** |
| NDJSON streaming | ✅ Per-state event emission | ❌ JSON blob at end | ✅ **THIS PHASE** |
| Shared runtime library | ✅ `@workos-inc/node` | ❌ Auth inline in templates | ✅ **THIS PHASE** |
| Multi-env credential store | ✅ `env add/switch/list` | ❌ Single `.env.local` | ✅ **THIS PHASE** |
| System keyring | ✅ `@napi-rs/keyring` | ❌ Plain file | ❌ DEFERRED (file-based is fine) |
| OAuth device flow | ✅ `workos login` | ❌ Not applicable | ❌ OUT OF SCOPE |

### Architectural Decisions (Locked by User)

| Decision | Choice | Rationale |
|----------|--------|-----------|
| XState scope | Full XState v5 (error recovery + pause/resume + state viz) | WorkOS ideology |
| NDJSON streaming | Yes — continuous events for CI/agent orchestration | CI-readiness from day 1 |
| Core package | Yes — extract & publish to Cisco Artifactory (`@cisco/authkit-core`) | Sensitive endpoints; not public |
| Credential storage | Keep `.env.local` for project credentials | Simplicity; keyring deferred |
| Multi-env | Yes — `env add/switch/list` with global `~/.cisco/authkit/envs/` store | Dev/staging/prod workflows |
| Artifactory auth | Scoped `.npmrc` + `AUTH_TOKEN` placeholder; added to `.gitignore` | Standard enterprise npm setup |

---

## Explicit Constraints (Carry-Forward from Phase 1 + Phase 2)

- **No hardcoded credentials** in any template or generated source file — only `process.env.VARIABLE` references
- **No template engine** (Handlebars, EJS, Mustache) — static files + `String.replace()`
- **No insecure cookie defaults** — `httpOnly: true`, `secure: import.meta.env.PROD`, `sameSite: 'strict'`
- **No `as any`, `@ts-ignore`** in any source file (TSC must remain clean)
- **Auth libraries only** — no hand-rolled OIDC/SAML; use Auth.js (SSR) or oidc-client-ts (SPA)
- **React SPA** uses `oidc-client-ts` with PKCE — no server secret, public client
- **Use `@auth/core`** (framework-agnostic), NOT framework-specific packages
- **XState v5** (not v4) — actor model, no `Machine()` factory API
- **NDJSON events must be machine-parseable** — one JSON object per line, no color codes when `!isTTY`
- **`@cisco/authkit-core`** must not embed Cisco endpoint URLs as hardcoded strings — pass them via constructor options (endpoints come from env vars in generated projects)
- **Global env store** (`~/.cisco/authkit/envs/`) must handle concurrent access gracefully (lock file or atomic writes)
- **`.npmrc` with Artifactory token placeholder** must be added to `.gitignore` by the scaffolder

---

## Phase 3 Architecture

### New Module Map

```
packages/cli/src/
├── machine/
│   ├── install-machine.ts        [NEW] XState v5 install actor
│   ├── install-machine.types.ts  [NEW] Context, Events, Output types
│   └── guards.ts                 [NEW] Guard predicates (canRetry, hasCredentials, etc.)
├── streaming/
│   ├── ndjson-emitter.ts         [NEW] Typed NDJSON event emitter (wraps output.ts)
│   └── event-types.ts            [NEW] All NDJSON event schemas (Zod-validated)
├── commands/
│   ├── env/
│   │   ├── add.ts                [NEW] `env add [name]` — prompt + store credentials
│   │   ├── switch.ts             [NEW] `env switch <name>` — set active env
│   │   ├── list.ts               [NEW] `env list` — display all envs
│   │   └── remove.ts             [NEW] `env remove <name>` — delete env
│   └── install.ts                [NEW] Extracted `install` command (currently inline in index.ts)
├── lib/
│   ├── env-store.ts              [NEW] Global env CRUD: ~/.cisco/authkit/envs/*.json
│   ├── framework-config.ts       [EXISTING — Phase 2]
│   └── credential-store.ts       [EXISTING — Phase 2]
├── utils/
│   ├── output.ts                 [EXISTING — Phase 2, minor additions]
│   └── redact.ts                 [EXISTING — Phase 2]
└── index.ts                      [REFACTOR] yargs router for install + env subcommands

packages/core/                    [NEW PACKAGE]
├── package.json                  (@cisco/authkit-core, private: false, publishConfig: Artifactory)
├── tsconfig.json
├── src/
│   ├── index.ts                  [NEW] Public API barrel
│   ├── session/
│   │   ├── session-manager.ts    [NEW] Framework-agnostic session helpers
│   │   └── session-types.ts      [NEW] CiscoSession, CiscoUser, TokenSet
│   ├── oidc/
│   │   ├── oidc-config.ts        [NEW] OIDC provider builder (wraps @auth/core)
│   │   └── pkce-utils.ts         [NEW] PKCE helpers for SPA/native flows
│   └── errors/
│       └── auth-errors.ts        [NEW] CiscoAuthError, CiscoSessionError (typed error hierarchy)
└── tests/
    └── session-manager.test.ts   [NEW] Unit tests for core session logic
```

### NDJSON Event Schema

Every event emitted to stdout follows this envelope:

```typescript
interface NDJSONEvent {
  type: string;             // e.g. 'detection:complete'
  ts: number;               // Unix ms timestamp
  level: 'info' | 'warn' | 'error' | 'success';
  payload: Record<string, unknown>;
}
```

**Event catalog** (emitted by XState state transitions):

| Event Type | State Trigger | Payload Keys |
|-----------|--------------|--------------|
| `cli:start` | Machine initialized | `version`, `framework?` |
| `detection:start` | Entering `detecting` state | `cwd` |
| `detection:complete` | `detecting` → `prompting` | `framework`, `confidence`, `method` |
| `detection:failed` | `detecting` → `error` | `error`, `retryable` |
| `prompting:start` | Entering `prompting` state | — |
| `prompting:complete` | `prompting` → `scaffolding` | `appType`, `provider`, `audience` |
| `env:loaded` | Env store pre-fills credentials | `envName`, `keys` |
| `scaffold:start` | Entering `scaffolding` state | `framework`, `files` |
| `scaffold:file` | Each file written | `path`, `bytes` |
| `scaffold:complete` | `scaffolding` → `done` | `filesWritten`, `framework` |
| `validation:start` | Entering `validating` state | — |
| `validation:complete` | `validating` → `done` | `valid`, `warnings` |
| `done` | Terminal success state | `durationMs`, `framework`, `nextSteps` |
| `error` | Any → `error` state | `code`, `message`, `retryable` |

### XState v5 Machine States

```
IDLE
  → detecting        (auto-start on machine init)
     → prompting     (detection success or user overrides)
     → error         (detection hard failure)
  → prompting
     → scaffolding   (user completes prompts)
     → cancelled     (user cancels)
  → scaffolding
     → validating    (all files written)
     → error         (file write failure — retryable)
  → validating
     → done          (validation passes)
     → error         (validation fails — retryable)
  → done             [terminal]
  → cancelled        [terminal]
  → error            [terminal — not retryable]
  → error:retry      [recoverable — loops back to last safe state]
```

### Env Store Layout

```
~/.cisco/authkit/
├── active-env          # plain text file: name of active env, e.g. "staging"
└── envs/
    ├── dev.json         # { name, credentials, createdAt, updatedAt }
    ├── staging.json
    └── prod.json
```

Each env file schema:
```typescript
interface EnvRecord {
  name: string;
  credentials: {
    clientId: string;
    clientSecret: string;       // stored as-is (file permissions: 0600)
    discoveryUrl?: string;
    tokenIntrospectionUrl?: string;
  };
  createdAt: string;  // ISO 8601
  updatedAt: string;  // ISO 8601
}
```

### Artifactory `.npmrc` Template (written by scaffolder)

```ini
@cisco:registry=https://repo-art.cisco.com/artifactory/api/npm/npm-remote/
//repo-art.cisco.com/artifactory/api/npm/npm-remote/:_authToken={{CISCO_ARTIFACTORY_TOKEN}}
//repo-art.cisco.com/artifactory/api/npm/npm-remote/:email={{CISCO_ARTIFACTORY_EMAIL}}
//repo-art.cisco.com/artifactory/api/npm/npm-remote/:always-auth=true
```

The `.npmrc` is added to `.gitignore` alongside `.env.local`.

---

## Task Breakdown

### Wave 1 — Core Infrastructure (Days 1–3)

#### Task 1: XState v5 Install Machine
**Priority**: CRITICAL PATH  
**Effort**: 2–3 days  
**Files**: `packages/cli/src/machine/install-machine.ts`, `install-machine.types.ts`, `guards.ts`

**DoD**:
- [x] XState v5 actor (`createMachine`) with all states listed in architecture above
- [x] Typed `Context` (carries `cwd`, `framework`, `config`, `projectInfo`, `error`, `retryCount`)
- [x] Typed `Events` union (DETECT, DETECT_DONE, DETECT_FAIL, PROMPT_DONE, CANCEL, SCAFFOLD_DONE, SCAFFOLD_FAIL, VALIDATE_DONE, VALIDATE_FAIL, RETRY)
- [x] Guard `canRetry`: `retryCount < 3`
- [x] Guard `hasCredentials`: context has non-empty clientId + discoveryUrl
- [x] Machine is **pure** — no side effects inside state nodes (actions are callbacks passed in)
- [x] `createActor(installMachine, { input: { cwd } })` API
- [x] Unit tests: each state transition tested in isolation
- [x] TSC clean, `bun test` passes

**Implementation Notes**:
- Use XState v5 `setup({ types, guards, actions })` factory
- `invoke` services for async operations (detect, scaffold) using `fromPromise`
- Pass `emit` callback via machine context so streaming adapter can attach
- Do NOT import `output.ts` from the machine — output is injected via `services` parameter

---

#### Task 2: NDJSON Event Emitter
**Priority**: CRITICAL PATH (depends on Task 1)  
**Effort**: 1 day  
**Files**: `packages/cli/src/streaming/ndjson-emitter.ts`, `event-types.ts`

**DoD**:
- [x] `NDJSONEmitter` class with typed `emit(event: NDJSONEvent)` method
- [x] In `human` output mode: events are pretty-printed to stderr (no JSON leakage to stdout)
- [x] In `json` output mode: events are written as NDJSON to stdout, one per line, no ANSI codes
- [x] `event-types.ts` exports a Zod schema for every event type in the catalog above (13 events)
- [x] `NDJSONEmitter` subscribes to the XState actor's `snapshot` changes and maps state → event
- [x] Events are ordered and non-overlapping (no duplicate `detection:start` on retry)
- [x] Unit tests: each event type validates against its Zod schema
- [x] TSC clean

**Implementation Notes**:
- Use `actor.subscribe(snapshot => ...)` from XState v5
- In `human` mode, map event types to `p.log.step()`, `p.log.success()`, `p.log.error()` (clack)
- NDJSON events go to **stdout**; human-readable spinners/logs go to **stderr**
- This separation is critical for piping: `create-cisco-authkit | jq .type`

---

#### Task 3: `@cisco/authkit-core` Package Scaffold
**Priority**: HIGH  
**Effort**: 1 day  
**Files**: `packages/core/package.json`, `tsconfig.json`, `src/index.ts`, turbo.json update

**DoD**:
- [x] `packages/core/` workspace created with correct `package.json`:
  ```json
  {
    "name": "@cisco/authkit-core",
    "version": "0.1.0",
    "private": false,
    "publishConfig": {
      "registry": "https://repo-art.cisco.com/artifactory/api/npm/npm-remote/"
    }
  }
  ```
- [x] `tsconfig.json` extends `../../tsconfig.base.json`
- [x] `src/index.ts` barrel with placeholder exports (populated in Task 4)
- [x] Added to `packages/*/` in root `package.json#workspaces`
- [x] `turbo.json` pipeline includes `@cisco/authkit-core#build`
- [x] `bun install` from root resolves workspace successfully
- [x] TSC clean

---

### Wave 2 — Core Package Implementation (Days 4–6)

#### Task 4: `@cisco/authkit-core` — Session + OIDC Helpers
**Priority**: HIGH  
**Effort**: 2–3 days  
**Files**: `packages/core/src/session/`, `packages/core/src/oidc/`, `packages/core/src/errors/`

**DoD**:
- [x] **`CiscoSession` type**: `{ user: CiscoUser, accessToken: string, expiresAt: number, refreshToken?: string }`
- [x] **`CiscoUser` type**: `{ sub: string, email: string, name?: string, groups?: string[], ciscoCec?: string }`
- [x] **`SessionManager`** class:
  - `get(): Promise<CiscoSession | null>` — reads from framework's session mechanism (abstract)
  - `refresh(): Promise<CiscoSession>` — triggers token refresh
  - `destroy(): Promise<void>` — invalidates session
  - `isExpired(session: CiscoSession): boolean`
- [x] **`OIDCConfig` builder**: `createOIDCConfig({ clientId, clientSecret, discoveryUrl, redirectUri, scopes })` → returns Auth.js-compatible provider config
- [x] **`PKCEUtils`**: `generateCodeVerifier()`, `generateCodeChallenge(verifier)`, `generateState()` — wrappers over Web Crypto API
- [x] **`CiscoAuthError`**: `code`, `message`, `retryable`, `originalError?` — extends `Error`
- [x] **`CiscoSessionError`**: extends `CiscoAuthError`, adds `sessionId?`
- [x] **No hardcoded endpoints** — all URLs passed via constructor/factory options
- [x] Minimum 20 unit tests in `packages/core/tests/`
- [x] `bun build` produces clean ESM + CJS dual output
- [x] TSC clean, no `as any`

**Critical**: The package must NOT import from `packages/cli/` — it is a standalone runtime library.

---

#### Task 5: Update Templates to Depend on `@cisco/authkit-core`
**Priority**: HIGH (depends on Task 4)  
**Effort**: 1–2 days  
**Files**: All `packages/cli/templates/` auth files; `packages/cli/src/scaffolder.ts`

**DoD**:
- [x] Each framework template imports types from `@cisco/authkit-core` instead of defining them inline:
  - `CiscoSession`, `CiscoUser` used in framework auth helpers
  - `CiscoAuthError` caught in error boundaries
- [x] `OIDC provider config` in each template calls `createOIDCConfig()` from core instead of manual object construction
- [x] `scaffolder.ts` adds `@cisco/authkit-core` to `package.json` `dependencies` when writing files
- [x] **`.npmrc` generation** added to `scaffolder.ts`:
  - Written to `{projectRoot}/.npmrc` with Artifactory registry config
  - `{{CISCO_ARTIFACTORY_TOKEN}}` and `{{CISCO_ARTIFACTORY_EMAIL}}` are literal placeholders (not substituted — developer fills them in)
  - `.npmrc` added to `.gitignore` (same logic as `.env.local`)
- [x] E2E smoke: all 6 frameworks still scaffold successfully; no `{{VAR}}` tokens remain in non-`.npmrc` files
- [x] `bun test` still passes ≥155 tests

---

### Wave 3 — Environment Management (Days 7–9)

#### Task 6: `lib/env-store.ts` — Global Credential Store
**Priority**: HIGH  
**Effort**: 1 day  
**Files**: `packages/cli/src/lib/env-store.ts`

**DoD**:
- [x] `EnvStore` class with methods:
  - `list(): Promise<EnvRecord[]>` — read all `~/.cisco/authkit/envs/*.json`
  - `get(name: string): Promise<EnvRecord | null>`
  - `add(name: string, creds: AuthCredentials): Promise<void>` — atomic write (write to `.tmp`, rename)
  - `remove(name: string): Promise<void>`
  - `getActive(): Promise<string | null>` — reads `~/.cisco/authkit/active-env`
  - `setActive(name: string): Promise<void>` — atomic write
- [x] Store directory auto-created on first use with `chmod 0700`
- [x] Each env file written with `chmod 0600` (no group/world read)
- [x] Atomic writes via temp file + rename (prevents partial writes on crash)
- [x] `EnvRecord` schema validated with Zod on read (corrupt files → `EnvStore.get()` returns `null`, logs warning)
- [x] 15+ unit tests using temp dir fixtures
- [x] TSC clean

---

#### Task 7: `env` Subcommands (`add`, `switch`, `list`, `remove`)
**Priority**: HIGH (depends on Task 6)  
**Effort**: 2 days  
**Files**: `packages/cli/src/commands/env/add.ts`, `switch.ts`, `list.ts`, `remove.ts`; `packages/cli/src/index.ts` (router)

**DoD**:
- [x] **`create-cisco-authkit env add [name]`**:
  - If name not provided, prompts `p.text({ message: 'Environment name?' })`
  - Prompts for `clientId` (text), `clientSecret` (password), `discoveryUrl` (text, optional), `tokenIntrospectionUrl` (text, optional)
  - Saves via `EnvStore.add()`
  - Offers to set as active: `p.confirm({ message: 'Set as active environment?' })`
  - Emits `env:added` NDJSON event in JSON mode
- [x] **`create-cisco-authkit env switch <name>`**:
  - Validates env exists before switching
  - Calls `EnvStore.setActive(name)`
  - Emits `env:switched` NDJSON event
- [x] **`create-cisco-authkit env list`**:
  - Table output in human mode (name | clientId (masked) | created | active★)
  - JSON array output in JSON mode
- [x] **`create-cisco-authkit env remove <name>`**:
  - Confirms before delete: `p.confirm({ message: 'Remove env X?' })`
  - Refuses to remove active env without switching first
  - Emits `env:removed` NDJSON event
- [x] **CLI routing in `index.ts`**: Switch from current `process.argv` parsing to **yargs**
  - `install` (default command, kept for backwards compatibility)
  - `env <subcommand>` command group
  - `--json` global flag wires to output mode
  - `--version` / `--help` preserved
- [x] **Integration with install flow**: If active env exists and `hasCredentials` guard passes, pre-fill `AuthConfig.credentials` from active env; emit `env:loaded` NDJSON event; prompt user to confirm or override
- [x] 20+ unit tests for env commands (mock `EnvStore`)
- [x] TSC clean

**New Dependencies**: `yargs`, `@types/yargs`

---

### Wave 4 — Wiring & Integration (Days 10–12)

#### Task 8: Wire XState Machine into CLI Entry Point
**Priority**: CRITICAL PATH (depends on Tasks 1, 2, 7)  
**Effort**: 1–2 days  
**Files**: `packages/cli/src/commands/install.ts`, `packages/cli/src/index.ts`

**DoD**:
- [x] Extract install logic from `index.ts` into `commands/install.ts`
- [x] `install.ts` creates the XState actor, attaches `NDJSONEmitter`, starts the machine
- [x] All async side effects (detect, scaffold, validate) are passed to the machine as `services` via `fromPromise`
- [x] Human-mode output (spinners, `p.intro`, `p.outro`, `p.note`) driven by actor subscription, not scattered through async functions
- [x] Cancellation: `Ctrl+C` sends `CANCEL` event to machine, actor stops cleanly, exit code 130
- [x] Error recovery: on any retryable error state, machine prompts `p.confirm({ message: 'Retry?' })` before looping
- [x] Exit codes:
  - `0` — success
  - `1` — non-retryable error
  - `2` — user cancelled
  - `130` — SIGINT
- [x] `bun test` passes all existing tests
- [x] TSC clean

---

#### Task 9: Scoped `.npmrc` + `.gitignore` Updates in Scaffolder
**Priority**: HIGH (this is also partially in Task 5 — finalize here)  
**Effort**: 0.5 days  
**Files**: `packages/cli/src/scaffolder.ts`, `packages/cli/src/lib/credential-store.ts`

**DoD**:
- [x] `.npmrc` content matches exactly:
  ```ini
  @cisco:registry=https://repo-art.cisco.com/artifactory/api/npm/npm-remote/
  //repo-art.cisco.com/artifactory/api/npm/npm-remote/:_authToken={{CISCO_ARTIFACTORY_TOKEN}}
  //repo-art.cisco.com/artifactory/api/npm/npm-remote/:email={{CISCO_ARTIFACTORY_EMAIL}}
  //repo-art.cisco.com/artifactory/api/npm/npm-remote/:always-auth=true
  ```
- [x] `.gitignore` additions: `.env.local`, `.npmrc` (in addition to existing `.env*.local` pattern)
- [x] If `.npmrc` already exists, scaffolder appends the `@cisco:registry` block (does not overwrite) — idempotent
- [x] `AUTH.md` updated with Artifactory setup instructions (token retrieval URL, how to set `CISCO_ARTIFACTORY_TOKEN`)
- [x] Tests: scaffolder test suite updated for new `.npmrc` write behavior

---

### Wave 5 — Hardening & Verification (Days 13–15)

#### Task 10: Test Coverage Uplift
**Priority**: HIGH  
**Effort**: 1–2 days  
**Files**: `packages/cli/tests/`, `packages/core/tests/`

**DoD**:
- [x] **XState machine tests** (Task 1 baseline + full coverage):
  - All state transitions tested
  - Guard predicates tested in isolation
  - Retry loop: 3 retries → terminal error
  - Cancellation tested
- [x] **NDJSON event tests**:
  - All 13 event types emit valid JSON (parseable, schema-valid)
  - Human mode: no JSON on stdout
  - JSON mode: no ANSI codes in output
- [x] **Env store tests** (Task 6):
  - Concurrent add (race condition test with `Promise.all`)
  - Corrupt file handling (Zod parse failure → returns null, doesn't crash)
  - Permission check: files created with 0600
- [x] **Env command integration tests** (Task 7):
  - `env add` → `env list` → `env switch` → `install` (pre-fill) full flow
- [x] **Total**: ≥200 tests passing (up from 155)
- [x] `bun test --coverage` reported (target: 80% line coverage on new code)

---

#### Task 11: E2E Smoke Test Update
**Priority**: HIGH (depends on Tasks 5, 8, 9)  
**Effort**: 0.5 days  
**Files**: `packages/cli/tests/e2e-smoke.ts`

**DoD**:
- [x] All 6 frameworks still scaffold successfully (existing check preserved)
- [x] `.npmrc` is written with correct `@cisco:registry` content
- [x] `.npmrc` is in `.gitignore`
- [x] `.env.local` is still in `.gitignore`
- [x] `package.json` in generated project includes `@cisco/authkit-core` as dependency
- [x] NDJSON mode: run CLI with `CISCO_NO_PROMPT=1` + `--json`, parse all stdout lines as JSON, verify `done` event present
- [x] All 6/6 frameworks PASS

---

#### Task 12: Documentation
**Priority**: MEDIUM  
**Effort**: 1 day  
**Files**: `README.md`, `packages/cli/templates/shared/AUTH.md`, `IMPLEMENTATION_GUIDE.md`

**DoD**:
- [x] `README.md` updated:
  - `env` subcommand documented with examples
  - NDJSON streaming section (pipe example: `create-cisco-authkit install | jq .type`)
  - Artifactory setup section (prerequisite before running)
- [x] `AUTH.md` updated:
  - Artifactory token retrieval steps
  - `.npmrc` setup instructions
  - Link to Cisco Artifactory portal
- [x] `IMPLEMENTATION_GUIDE.md` updated with Phase 3 patterns

---

## Dependency Graph

```
Task 3 (core scaffold)
  └── Task 4 (core implementation)
        └── Task 5 (templates update)
              └── Task 9 (npmrc/gitignore)

Task 1 (XState machine)
  └── Task 2 (NDJSON emitter)
        └── Task 8 (wire into CLI)

Task 6 (env store)
  └── Task 7 (env commands + yargs routing)
        └── Task 8 (wire into CLI — env pre-fill)

Task 8 → Task 10 (testing) → Task 11 (E2E smoke) → Task 12 (docs)
Task 5 → Task 10 (testing)
Task 7 → Task 10 (testing)
```

**Parallel execution**: Tasks 1, 3, and 6 can run in parallel (Wave 1+2 overlap). Task 2, 4, 7 run next. Task 8 and 5 run in parallel (Wave 4). Task 10, 11, 12 run in parallel (Wave 5).

---

## New Dependencies

| Package | Version | Reason | Added To |
|---------|---------|--------|----------|
| `xstate` | `^5.0.0` | State machine | `packages/cli` |
| `@xstate/store` | `^5.0.0` | XState v5 utilities | `packages/cli` |
| `yargs` | `^17.0.0` | CLI routing (`env` subcommand) | `packages/cli` |
| `@types/yargs` | `^17.0.0` | TypeScript types | `packages/cli` devDeps |
| `zod` | `^3.0.0` | NDJSON schema validation + env file validation | `packages/cli` + `packages/core` |

**Note**: No `@napi-rs/keyring` (deferred). No new native binary dependencies.

---

## Definition of Done (Phase 3 Gate)

All of the following must be true before Phase 3 is considered complete:

- [x] `bun test` passes ≥200 tests with 0 failures
- [x] `tsc --noEmit` exits 0 across all packages
- [x] E2E smoke: 6/6 frameworks PASS, including `.npmrc` + `.gitignore` checks
- [x] NDJSON smoke: `create-cisco-authkit install --json | jq .type` produces valid event stream
- [x] `create-cisco-authkit env add staging` → `env list` → `env switch staging` flow works end-to-end
- [x] `packages/core/` builds with `bun build` to clean ESM + CJS output
- [x] No `as any`, `@ts-ignore`, `@ts-expect-error` in any source file
- [x] No hardcoded Cisco endpoint URLs in `packages/core/` source
- [x] `.npmrc` written by scaffolder matches exact format specified above
- [x] `README.md` reflects new Phase 3 capabilities

---

## Risk Register

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| XState v5 learning curve (actor model API is new) | Medium | High | Spike Task 1 with minimal machine first; reference XState v5 docs throughout |
| `packages/core` circular dep with `packages/cli` | Low | High | Strict rule: `core` imports nothing from `cli`; enforced by TypeScript project references |
| Env store file permissions (Windows compat) | Medium | Medium | Use `fs.chmod` with try/catch on Windows (chmod is no-op on Windows, acceptable) |
| Template updates break existing E2E smoke | Low | Medium | E2E smoke runs after every template change; catch regressions immediately |
| Yargs migration breaks `--version` / `--help` | Low | Low | Preserve exact flag behavior; add tests for both flags |
| Artifactory `.npmrc` format changes | Low | Low | Template is static; update in one place if format changes |

---

## Estimated Timeline

| Wave | Tasks | Days | Parallel? |
|------|-------|------|-----------|
| Wave 1 | 1 (XState), 3 (core scaffold), 6 (env store) | 1–3 | ✅ All 3 parallel |
| Wave 2 | 2 (NDJSON), 4 (core impl), 7 (env commands) | 4–7 | ✅ All 3 parallel |
| Wave 3 | 5 (templates + npmrc) | 8–9 | — |
| Wave 4 | 8 (wire CLI), 9 (npmrc finalize) | 10–12 | ✅ Partial parallel |
| Wave 5 | 10 (tests), 11 (E2E), 12 (docs) | 13–15 | ✅ All 3 parallel |

**Total**: 12–15 days  
**Critical path**: Task 1 → Task 2 → Task 8 → Task 11 (12 days minimum)
