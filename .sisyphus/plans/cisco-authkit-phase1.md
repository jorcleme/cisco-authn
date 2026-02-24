# cisco-authkit Phase 1: Monorepo Scaffold + CLI + SvelteKit Templates

## TL;DR

> **Quick Summary**: Initialize the `cisco-authkit` monorepo (bun workspaces + Turborepo + Changesets), build the fully-functional `create-cisco-authkit` interactive CLI with the complete Cisco auth decision tree, and deliver working SvelteKit + OpenID Connect (Authorization Code, confidential client) templates as the first end-to-end path. All other framework adapter packages are scaffolded as stubs.
>
> **Deliverables**:
> - `cisco-authkit/` monorepo root (package.json, turbo.json, tsconfig.base.json, .changeset/)
> - `packages/cli/` — fully implemented `create-cisco-authkit` binary
> - `packages/cli/templates/` — SvelteKit + auth-code-server templates (complete); all others stubbed
> - `packages/core/`, `packages/sveltekit/`, `packages/nextjs/`, `packages/nuxt/`, `packages/python/` — empty stubs
> - `bun test` unit tests for CLI scaffolding logic
>
> **Estimated Effort**: Large
> **Parallel Execution**: YES — 5 waves
> **Critical Path**: Task 1 → Task 3 → Task 6 → Task 8 → Task 12 → Task 15

---

## Context

### Original Request
Build a monorepo CLI tool that walks Cisco developers through an auth decision tree (workforce vs non-workforce, DUO vs Okta, SPA vs Web App vs API, SAML vs OpenID Connect) and scaffolds a fully-configured project. Phase 1 delivers the complete interactive CLI and SvelteKit + OpenID Connect as the first working E2E template path.

### Interview Summary

**Key Discussions**:
- **Package manager**: Bun workspaces (standard `"workspaces"` field) — pnpm not installed; CLAUDE.md mandates bun. Bun `--help` confirms it reads workspaces from the standard `"workspaces"` field.
- **Template engine**: Static files + `String.replace()` with `{{VARIABLE}}` placeholders — no Handlebars/EJS. Proven by create-svelte, create-next-app, create-astro.
- **Phase 1 scope**: Full monorepo scaffold + complete CLI + SvelteKit + OpenID Connect templates as first E2E path. All other framework adapters = stubs.
- **Tests**: YES — bun test for CLI logic (substitution, scaffolder, type validation).
- **Root package.json name**: `cisco-authkit` (monorepo root). CLI package: `create-cisco-authkit`.
- **SvelteKit client type**: CONFIDENTIAL (server-side web app uses `CLIENT_SECRET`, no PKCE required in Phase 1).

**Research Findings**:
- `@clack/prompts` `group({ results })` pattern: each prompt receives previous answers — perfect for conditional decision tree
- Auth decision tree collapses to 4 canonical flow types: `client-credentials`, `auth-code-pkce`, `auth-code-server`, `saml`
- Templates use two-axis architecture (`auth-flows/` × `framework-wiring/`) to avoid template explosion
- tsup `banner: { js: '#!/usr/bin/env node' }` injects shebang; use `format: ['cjs']` for broadest compatibility
- Turborepo `dependsOn: ["^build"]` ensures inter-package build ordering

### Metis Review

**Identified Gaps** (all auto-resolved):
- Cookie security flags: resolved — use `httpOnly: true, secure: import.meta.env.PROD, sameSite: 'strict'` in all session-setting code
- SvelteKit env vars: resolved — use `$env/static/private` (type-safe, build-time substitution)
- Directory conflict handling: resolved — scaffolder checks existence, prompts user before overwrite
- Substitution validation: resolved — scaffolder validates all `{{VAR}}` tokens are defined before writing any file
- Bun workspace syntax: Metis claimed `"bun-workspaces"` — **INCORRECT**. Verified via `bun --help`: standard `"workspaces"` field. Plan uses standard syntax.

---

## Work Objectives

### Core Objective
Build a functional `create-cisco-authkit` CLI that a Cisco developer can run, answer 6-7 questions, and receive a fully-configured SvelteKit project with Cisco SSO auth wired and ready.

### Concrete Deliverables
- `cisco-authkit/` monorepo root files
- `packages/cli/dist/index.js` — executable binary (`create-cisco-authkit` command)
- `packages/cli/templates/` — SvelteKit + auth-code-server templates (complete); stubs for all others
- `packages/cli/tests/` — unit tests passing with `bun test`
- `packages/core/`, `packages/sveltekit/`, `packages/nextjs/`, `packages/nuxt/`, `packages/python/` — stub `package.json` + empty `src/index.ts`

### Definition of Done
- [ ] `bun install` from root succeeds — all workspaces linked
- [ ] `bun run build` via turbo compiles CLI to `packages/cli/dist/`
- [ ] `packages/cli/dist/index.js` is executable (`chmod +x` or shebang works)
- [ ] Running the CLI end-to-end with SvelteKit + Workforce DUO + Web App + OpenID generates valid project structure
- [ ] `bun test` in `packages/cli/` passes all unit tests (≥90% of scaffolding logic covered)
- [ ] All 6 package stubs install and resolve as workspaces

### Must Have
- Full `@clack/prompts` decision tree: audience → provider → app type → integration → framework → optional creds → project name
- `AuthConfig` TypeScript interface driving all template resolution
- SvelteKit templates: `hooks.server.ts`, `routes/auth/login|callback|logout`, `+page.server.ts`, `lib/server/auth.ts`
- `cisco-auth.config.ts` template pre-filled with Cisco endpoint URLs based on provider selection
- `.env.example` and `.env` (when creds provided) generated — credentials NEVER in source code
- `AUTH.md` generated explaining the chosen auth path and CCI registration steps
- Directory existence check — prompt before overwrite
- All `{{VAR}}` substitutions validated before any file is written

### Must NOT Have (Guardrails)
- **No hardcoded credentials** in any template or generated source file — only `$env/static/private` references
- **No PKCE implementation in Phase 1** — Phase 1 is Web App (confidential client); PKCE belongs in `auth-code-pkce` flow (stub)
- **No `@cisco/authkit-core` implementation** — templates contain inline auth logic for now; extraction is Phase 2
- **No publishing steps** — no npm/Artifactory publish scripts
- **No `"bun-workspaces"` field** — use standard `"workspaces"` field in package.json
- **No template engine dependency** (Handlebars, EJS, Mustache) — use static files + `String.replace()`
- **No insecure cookie defaults** — all session cookies must have `httpOnly: true`, `secure: import.meta.env.PROD`, `sameSite: 'strict'`
- **No AI slop**: no generic names like `data`, `result`, `item`; no excessive JSDoc; no over-abstraction of simple file copy logic

---

## Verification Strategy

> **ZERO HUMAN INTERVENTION** — ALL verification is agent-executed.

### Test Decision
- **Infrastructure exists**: NO (building from scratch)
- **Automated tests**: YES (tests-after) — bun test for unit tests after implementation
- **Framework**: `bun test` (built-in, no config needed)
- **TDD**: No (static template files don't lend themselves to TDD)

### QA Policy
Every task includes agent-executed QA scenarios. Evidence saved to `.sisyphus/evidence/task-{N}-{slug}.{ext}`.

- **CLI interaction**: `interactive_bash` (tmux) — send keystrokes, validate output
- **File generation**: `Bash` — verify expected files exist with correct content
- **TypeScript**: `Bash (bun run check)` — type-check generated projects
- **Unit tests**: `Bash (bun test)` — run test suite

---

## Execution Strategy

### Parallel Execution Waves

```
Wave 1 (Start Immediately — monorepo foundation, 4 parallel):
├── Task 1:  Root monorepo scaffold (package.json, turbo.json, tsconfig.base, .changeset, .gitignore, README) [quick]
├── Task 2:  CLI package scaffold (packages/cli/ package.json, tsconfig, tsup.config) [quick]
├── Task 3:  AuthConfig TypeScript types (packages/cli/src/types.ts) [quick]
└── Task 4:  Stub adapter packages (core, sveltekit, nextjs, nuxt, python) [quick]

Wave 2 (After Wave 1 — core CLI modules, 3 parallel):
├── Task 5:  Decision tree prompts (packages/cli/src/prompts.ts) [unspecified-high]
├── Task 6:  Template substitution engine (packages/cli/src/substitution.ts) [quick]
└── Task 7:  Shared templates (templates/shared/ — env.example, AUTH.md, cisco-auth.config.ts, .gitignore) [unspecified-high]

Wave 3 (After Wave 2 — template content + scaffolder, 3 parallel):
├── Task 8:  Scaffolder orchestrator (packages/cli/src/scaffolder.ts) [unspecified-high]
├── Task 9:  auth-code-server auth flow template (templates/auth-flows/auth-code-server/oidc-flow.ts) [unspecified-high]
└── Task 10: SvelteKit framework wiring templates (templates/framework-wiring/sveltekit/) [unspecified-high]

Wave 4 (After Wave 3 — integration + tests, 3 parallel):
├── Task 11: Stub templates for other auth flows + frameworks [quick]
├── Task 12: CLI binary entrypoint (packages/cli/src/index.ts) [unspecified-high]
└── Task 13: Unit tests for substitution engine (tests/substitution.test.ts) [quick]

Wave 5 (After Wave 4 — build + remaining tests, 2 parallel):
├── Task 14: Unit tests for scaffolder (tests/scaffolder.test.ts) [unspecified-high]
└── Task 15: tsup build config + E2E CLI smoke test [unspecified-high]

Wave FINAL (After ALL tasks — 4 parallel reviewers):
├── Task F1: Plan compliance audit [oracle]
├── Task F2: Code quality + bun test [unspecified-high]
├── Task F3: Real E2E QA — run CLI end-to-end [unspecified-high]
└── Task F4: Scope fidelity check [deep]

Critical Path: T1 → T3 → T6 → T8 → T12 → T15 → FINAL
Parallel Speedup: ~65% faster than sequential
Max Concurrent: 4 (Wave 1)
```

### Dependency Matrix

| Task | Blocked By | Blocks |
|------|-----------|--------|
| 1 | — | 2, 4, 5, 6, 7 |
| 2 | 1 | 5, 6, 7, 12, 15 |
| 3 | 1 | 5, 6, 7, 8, 9, 10 |
| 4 | 1 | F1 |
| 5 | 1, 2, 3 | 8, 12 |
| 6 | 1, 2, 3 | 8, 13 |
| 7 | 1, 2, 3 | 8 |
| 8 | 5, 6, 7 | 12, 14 |
| 9 | 1, 2, 3 | 10, 14 |
| 10 | 9 | 11, 14 |
| 11 | 9, 10 | 15 |
| 12 | 8, 5 | 15 |
| 13 | 6 | 14 |
| 14 | 8, 9, 10, 13 | 15 |
| 15 | 11, 12, 14 | F1-F4 |

### Agent Dispatch Summary

- **Wave 1** (4): T1 → `quick`, T2 → `quick`, T3 → `quick`, T4 → `quick`
- **Wave 2** (3): T5 → `unspecified-high`, T6 → `quick`, T7 → `unspecified-high`
- **Wave 3** (3): T8 → `unspecified-high`, T9 → `unspecified-high`, T10 → `unspecified-high`
- **Wave 4** (3): T11 → `quick`, T12 → `unspecified-high`, T13 → `quick`
- **Wave 5** (2): T14 → `unspecified-high`, T15 → `unspecified-high`
- **FINAL** (4): F1 → `oracle`, F2 → `unspecified-high`, F3 → `unspecified-high`, F4 → `deep`

---

## TODOs

 [x] 1. Root Monorepo Scaffold

  **What to do**:
  - Create `package.json` at repo root with: `name: "cisco-authkit"`, `private: true`, `workspaces: ["packages/*"]`, `packageManager: "bun@1.3.8"`, `engines: { node: ">=18.0.0" }`, and scripts: `build: "turbo run build"`, `dev: "turbo run dev"`, `test: "turbo run test"`, `lint: "turbo run lint"`
  - Create `turbo.json` with pipeline: `build` (dependsOn `["^build"]`, outputs `["dist/**"]`), `dev` (cache: false), `test` (dependsOn `["build"]`, cache: true), `lint` (cache: true). Use `$schema: "https://turbo.build/schema.json"`.
  - Create `tsconfig.base.json` with: `strict: true`, `target: "ES2022"`, `module: "ESNext"`, `moduleResolution: "Bundler"`, `declaration: true`, `declarationMap: true`, `composite: true`, `esModuleInterop: true`, `skipLibCheck: true`, `baseUrl: "."`. Do NOT add `paths` (each package handles its own).
  - Create `.changeset/config.json` with: `changelog: "@changesets/cli/changelog"`, `commit: false`, `access: "restricted"`, `baseBranch: "main"`, `updateInternalDependencies: "patch"`, `ignore: ["packages/python"]` (Python uses separate packaging).
  - Create `.gitignore` covering: `node_modules/`, `dist/`, `.env` (but NOT `.env.example`), `.turbo/`, `*.tsbuildinfo`, `bun.lock`.
  - Create `README.md` with: project overview, monorepo structure listing all packages, quickstart commands (`bun install`, `bun run build`, `bunx create-cisco-authkit`), and Phase 1 status note.

  **Must NOT do**:
  - Do NOT add `pnpm-workspace.yaml` — bun uses the `workspaces` field in package.json
  - Do NOT add `"bun-workspaces"` field — the standard `"workspaces"` field is correct
  - Do NOT add publishing scripts or Artifactory config

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Pure file creation with known content, no logic, no dependencies to resolve
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Tasks 2, 3, 4)
  - **Blocks**: Tasks 2, 4, 5, 6, 7
  - **Blocked By**: None

  **References**:

  **Pattern References**:
  - Turborepo monorepo example: `turbo.json` schema at https://turbo.build/schema.json — use `pipeline` key with `dependsOn: ["^build"]`
  - Changesets monorepo: https://github.com/changesets/changesets/blob/main/docs/config-file-options.md — `baseBranch`, `access: "restricted"` for internal packages

  **External References**:
  - Bun workspaces: `bun --help` confirms `--workspaces` reads from `"workspaces"` field in package.json
  - tsconfig composite projects: https://www.typescriptlang.org/docs/handbook/project-references.html

  **Acceptance Criteria**:
  - [ ] `package.json` exists with `"workspaces": ["packages/*"]`, `"private": true`, `"packageManager": "bun@1.3.8"`
  - [ ] `turbo.json` valid JSON with `build.dependsOn: ["^build"]`
  - [ ] `tsconfig.base.json` has `"strict": true` and `"composite": true`
  - [ ] `.changeset/config.json` has `"baseBranch": "main"`
  - [ ] `.gitignore` includes `.env` but NOT `.env.example`

  **QA Scenarios**:

  ```
  Scenario: Workspace structure is valid
    Tool: Bash
    Steps:
      1. Run: bun install (from repo root)
      2. Assert exit code 0
      3. Assert output does NOT contain "error" or "failed"
    Expected Result: bun install succeeds, workspace packages linked
    Evidence: .sisyphus/evidence/task-1-workspace-install.txt

  Scenario: Turbo config is valid JSON
    Tool: Bash
    Steps:
      1. Run: bun x turbo --version
      2. Run: cat turbo.json | bun -e "JSON.parse(require('fs').readFileSync('turbo.json','utf8')); console.log('valid')"
      3. Assert output is "valid"
    Expected Result: turbo.json parses without errors
    Evidence: .sisyphus/evidence/task-1-turbo-valid.txt
  ```

  **Commit**: YES (Wave 1 group commit with Tasks 2–4)
  - Message: `feat(monorepo): initialize cisco-authkit workspace structure`

 [x] 2. CLI Package Scaffold

  **What to do**:
  - Create `packages/cli/package.json` with:
    - `name: "create-cisco-authkit"`
    - `version: "0.1.0"`
    - `type: "module"` (tsup output uses CJS explicitly, source is ESM)
    - `bin: { "create-cisco-authkit": "./dist/index.js" }`
    - `main: "./dist/index.js"`
    - `files: ["dist", "templates"]` — templates must be included in npm package
    - `scripts: { build: "tsup", dev: "tsup --watch" }`
    - `dependencies`: `@clack/prompts: "^0.9.0"`, `picocolors: "^1.1.0"`
    - `devDependencies`: `tsup: "^8.0.0"`, `typescript: "^5.5.0"`, `@types/node: "^22.0.0"`
  - Create `packages/cli/tsconfig.json` extending base:
    ```json
    {
      "extends": "../../tsconfig.base.json",
      "compilerOptions": {
        "outDir": "dist",
        "rootDir": "src",
        "module": "ESNext",
        "moduleResolution": "Bundler"
      },
      "include": ["src"]
    }
    ```
  - Create `packages/cli/tsup.config.ts`:
    ```typescript
    import { defineConfig } from 'tsup';
    export default defineConfig({
      entry: { index: 'src/index.ts' },
      format: ['cjs'],
      target: 'node18',
      splitting: false,
      clean: true,
      dts: false,
      sourcemap: false,
      banner: { js: '#!/usr/bin/env node' },
    });
    ```
  - Create `packages/cli/src/.gitkeep` (empty, placeholder until Task 3 fills src/)

  **Must NOT do**:
  - Do NOT include `dts: true` in tsup — CLI bin doesn't need type declarations
  - Do NOT add Handlebars, EJS, or any template engine as a dependency
  - Do NOT set `format: ['esm']` — shebang requires CJS for broadest Node compatibility

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Pure config file creation with known content
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Tasks 1, 3, 4)
  - **Blocks**: Tasks 5, 6, 7, 12, 15
  - **Blocked By**: Task 1

  **References**:

  **Pattern References**:
  - tsup CJS + shebang banner pattern (from research): `banner: { js: '#!/usr/bin/env node' }` with `format: ['cjs']`
  - `files` field MUST include `templates` — this is how the templates ship with the npm package

  **External References**:
  - tsup docs: https://tsup.egoist.dev/#config-file
  - @clack/prompts: https://www.npmjs.com/package/@clack/prompts (verify latest version on install)

  **Acceptance Criteria**:
  - [ ] `packages/cli/package.json` exists with `bin.create-cisco-authkit` pointing to `./dist/index.js`
  - [ ] `packages/cli/package.json` has `"files": ["dist", "templates"]`
  - [ ] `packages/cli/tsup.config.ts` has `format: ['cjs']` and `banner: { js: '#!/usr/bin/env node' }`
  - [ ] `packages/cli/tsconfig.json` extends `../../tsconfig.base.json`

  **QA Scenarios**:

  ```
  Scenario: bun install resolves CLI dependencies
    Tool: Bash
    Steps:
      1. Run: bun install (from repo root, after Task 1 is complete)
      2. Assert: node_modules/@clack/prompts exists under packages/cli/ or root node_modules
      3. Assert: no "unresolved" or "missing" errors
    Expected Result: All CLI dependencies installed
    Evidence: .sisyphus/evidence/task-2-deps-installed.txt
  ```

  **Commit**: YES (Wave 1 group commit with Tasks 1, 3, 4)
  - Message: `feat(monorepo): initialize cisco-authkit workspace structure`

 [x] 3. AuthConfig TypeScript Types

  **What to do**:
  - Create `packages/cli/src/types.ts` with ALL types that drive the CLI and scaffolder:

  ```typescript
  // The four canonical auth flow patterns
  export type AuthFlow =
    | 'auth-code-server'    // Web App + OpenID Connect (confidential client)
    | 'auth-code-pkce'      // SPA (public client + PKCE)
    | 'client-credentials'  // API / App-to-App (machine-to-machine)
    | 'saml';               // Web App + SAML SP

  export type Audience = 'workforce' | 'non-workforce';
  export type Provider = 'duo' | 'okta' | 'non-workforce';
  export type AppType = 'native' | 'spa' | 'web-app' | 'api';
  export type Integration = 'openid' | 'saml';
  export type ApiPattern = 'app-to-app' | 'mashery' | 'mulesoft';
  export type Framework = 'sveltekit' | 'nextjs' | 'nuxt' | 'python' | 'ts-lib';

  export interface AuthCredentials {
    clientId?: string;
    clientSecret?: string;
    discoveryUrl?: string;
    tokenIntrospectionUrl?: string;
  }

  // The primary data contract — produced by prompts.ts, consumed by scaffolder.ts
  export interface AuthConfig {
    audience: Audience;
    provider: Provider;
    appType: AppType;
    integration?: Integration;        // Only for web-app
    apiPattern?: ApiPattern;          // Only for API paths
    authFlow: AuthFlow;               // Derived field — computed from above
    framework: Framework;
    projectName: string;
    credentials?: AuthCredentials;    // Optional — only written to .env
  }

  // Template substitution variables — all string values for String.replace()
  export interface TemplateVars {
    PROJECT_NAME: string;
    CISCO_CLIENT_ID: string;          // Value or placeholder string
    CISCO_CLIENT_SECRET: string;
    CISCO_DISCOVERY_URL: string;
    CISCO_TOKEN_URL: string;
    CISCO_AUTH_URL: string;
    CISCO_CALLBACK_PATH: string;
    CISCO_LOGOUT_PATH: string;
    AUDIENCE_LABEL: string;           // Human-readable for AUTH.md
    PROVIDER_LABEL: string;
    FLOW_LABEL: string;
    FRAMEWORK_LABEL: string;
  }

  // Scaffolder input contract
  export interface ScaffoldOptions {
    config: AuthConfig;
    destDir: string;
    overwrite: boolean;
  }
  ```

  - Also export a `deriveAuthFlow(config: Omit<AuthConfig, 'authFlow'>): AuthFlow` pure function that maps audience/provider/appType/integration to the correct `AuthFlow` enum value. This is the single source of truth for the mapping.
  - Also export `CISCO_ENDPOINTS` constant:
  ```typescript
  export const CISCO_ENDPOINTS = {
    duo: {
      discoveryUrl: 'https://cloudsso.cisco.com/oauth2/default/.well-known/openid-configuration',
      authUrl: 'https://cloudsso.cisco.com/oauth2/default/v1/authorize',
      tokenUrl: 'https://cloudsso.cisco.com/oauth2/default/v1/token',
    },
    okta: {
      discoveryUrl: 'https://id.cisco.com/oauth2/default/.well-known/openid-configuration',
      authUrl: 'https://id.cisco.com/oauth2/default/v1/authorize',
      tokenUrl: 'https://id.cisco.com/oauth2/default/v1/token',
    },
    'non-workforce': {
      discoveryUrl: 'https://id.cisco.com/oauth2/default/.well-known/openid-configuration',
      authUrl: 'https://id.cisco.com/oauth2/default/v1/authorize',
      tokenUrl: 'https://id.cisco.com/oauth2/default/v1/token',
    },
  } as const;
  ```

  **Must NOT do**:
  - Do NOT add runtime validation (zod/etc.) — types only, no dependencies
  - Do NOT add `any` types
  - Do NOT create `AuthConfig` with optional `authFlow` — it must be a required derived field after prompts complete

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Pure TypeScript type definitions with no external dependencies
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Tasks 1, 2, 4)
  - **Blocks**: Tasks 5, 6, 7, 8, 9, 10
  - **Blocked By**: Task 1

  **References**:

  **Pattern References**:
  - `AuthConfig` interface defined in original spec: see project bootstrap prompt section "Auth Config Type"
  - Cisco endpoints: Python example in spec confirms `https://id.cisco.com/oauth2/default/v1/token` for non-workforce
  - Duo endpoint: `https://cloudsso.cisco.com` — Cisco's internal Duo SSO domain

  **Acceptance Criteria**:
  - [ ] `packages/cli/src/types.ts` exports: `AuthConfig`, `AuthFlow`, `Audience`, `Provider`, `AppType`, `Integration`, `Framework`, `TemplateVars`, `ScaffoldOptions`, `CISCO_ENDPOINTS`, `deriveAuthFlow`
  - [ ] `bun x tsc --noEmit` on `packages/cli/src/types.ts` passes with zero errors
  - [ ] `deriveAuthFlow` is a pure function with no side effects

  **QA Scenarios**:

  ```
  Scenario: Types compile cleanly
    Tool: Bash
    Steps:
      1. Run: cd packages/cli && bun x tsc --noEmit src/types.ts
      2. Assert exit code 0
      3. Assert stdout/stderr contains zero "error TS" messages
    Expected Result: Zero TypeScript errors
    Evidence: .sisyphus/evidence/task-3-types-compile.txt

  Scenario: deriveAuthFlow returns correct values
    Tool: Bash
    Steps:
      1. Create test script: bun -e "import { deriveAuthFlow } from './packages/cli/src/types.ts'; console.log(deriveAuthFlow({ audience: 'workforce', provider: 'duo', appType: 'web-app', integration: 'openid' }))"
      2. Assert output is "auth-code-server"
    Expected Result: Correct AuthFlow enum value returned
    Evidence: .sisyphus/evidence/task-3-derive-auth-flow.txt
  ```

  **Commit**: YES (Wave 1 group commit with Tasks 1, 2, 4)
  - Message: `feat(monorepo): initialize cisco-authkit workspace structure`

 [x] 4. Stub Adapter Packages

  **What to do**:
  Create minimal stub packages for all non-CLI packages. Each stub is a valid workspace package but contains no implementation.

  **For each TypeScript package** (`packages/core/`, `packages/sveltekit/`, `packages/nextjs/`, `packages/nuxt/`):
  - `package.json` with name, version `0.0.1`, `private: false`, `type: "module"`, `main: "./dist/index.js"`, `exports: { ".": "./dist/index.js" }`, `scripts: { build: "tsup src/index.ts --format esm --dts" }`
  - `tsconfig.json` extending `../../tsconfig.base.json`
  - `src/index.ts` containing only: `// TODO: Phase 2 implementation` and `export {};`

  **Package names and peer deps**:
  - `packages/core/`: name `@cisco/authkit-core` — no peer deps
  - `packages/sveltekit/`: name `@cisco/authkit-sveltekit` — peerDeps: `@sveltejs/kit: "^2.0.0"`, deps: `@cisco/authkit-core: "workspace:*"`
  - `packages/nextjs/`: name `@cisco/authkit-nextjs` — peerDeps: `next: "^14.0.0"`, `react: "^18.0.0"`, deps: `@cisco/authkit-core: "workspace:*"`
  - `packages/nuxt/`: name `@cisco/authkit-nuxt` — peerDeps: `nuxt: "^3.0.0"`, deps: `@cisco/authkit-core: "workspace:*"`

  **For the Python package** (`packages/python/`):
  - `pyproject.toml` with: `[project] name = "cisco-authkit"`, `version = "0.1.0"`, `requires-python = ">=3.9"`, `dependencies = []`
  - `cisco_authkit/__init__.py` containing only: `# TODO: Phase 2 implementation`
  - `cisco_authkit/py.typed` (empty marker file for PEP 561)
  - `README.md` (stub)

  **Must NOT do**:
  - Do NOT implement any auth logic — these are stubs only
  - Do NOT add `@cisco/authkit-core` as a dep of `core` itself (circular)
  - Do NOT set `private: true` on the adapter packages — they will be published later

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Repetitive boilerplate creation across 5 packages
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Tasks 1, 2, 3)
  - **Blocks**: F1 (final audit checks all packages resolve)
  - **Blocked By**: Task 1

  **References**:

  **Pattern References**:
  - Workspace cross-references: `"@cisco/authkit-core": "workspace:*"` — bun resolves workspace packages by this syntax
  - Python PEP 561: `py.typed` marker needed for typed Python packages

  **Acceptance Criteria**:
  - [ ] All 4 TypeScript stubs have `src/index.ts` with `export {}`
  - [ ] `packages/python/pyproject.toml` exists with correct `[project]` table
  - [ ] `bun install` from root resolves all 6 packages without errors
  - [ ] `bun list` shows all workspace packages linked

  **QA Scenarios**:

  ```
  Scenario: All workspace packages resolve
    Tool: Bash
    Steps:
      1. Run: bun install (from root)
      2. Run: bun list 2>&1 | grep -E "(create-cisco-authkit|@cisco/|cisco-authkit)"
      3. Assert: 6 package names appear in output
    Expected Result: All workspace packages listed
    Evidence: .sisyphus/evidence/task-4-workspace-list.txt

  Scenario: TypeScript stubs compile (no implementation errors)
    Tool: Bash
    Steps:
      1. Run: for pkg in core sveltekit nextjs nuxt; do cd packages/$pkg && bun x tsc --noEmit && cd ../..; done
      2. Assert: zero errors for each package
    Expected Result: All stub packages type-check cleanly
    Evidence: .sisyphus/evidence/task-4-stubs-typecheck.txt
  ```

  **Commit**: YES (Wave 1 group commit with Tasks 1, 2, 3)
  - Message: `feat(monorepo): initialize cisco-authkit workspace structure`

 [x] 5. Decision Tree Prompts

  **What to do**:
  Create `packages/cli/src/prompts.ts` that implements the full Cisco auth decision tree using `@clack/prompts` and returns a complete `AuthConfig`.

  The function signature: `export async function collectAuthConfig(): Promise<AuthConfig>`

  **Decision tree flow** (implemented with `group({ results })` for conditional options):

  ```typescript
  import * as p from '@clack/prompts';
  import { AuthConfig, deriveAuthFlow, Framework } from './types.js';

  export async function collectAuthConfig(): Promise<AuthConfig> {
    p.intro('create-cisco-authkit');

    const answers = await p.group(
      {
        // Step 1: Audience
        audience: () => p.select({
          message: 'What is your user audience?',
          options: [
            { value: 'workforce', label: 'Workforce', hint: 'Cisco employees — uses DUO or Okta' },
            { value: 'non-workforce', label: 'Non-Workforce', hint: 'External users, partners, customers' },
          ],
        }),

        // Step 2: Provider (conditional — workforce only)
        provider: ({ results }) => {
          if (results.audience === 'workforce') {
            return p.select({
              message: 'Which identity platform?',
              options: [
                { value: 'duo', label: 'Workforce DUO', hint: 'SSO with Duo MFA — most common for internal apps' },
                { value: 'okta', label: 'Workforce Okta', hint: 'ONLY if APIs exposed via Mashery or Mulesoft' },
              ],
            });
          }
          // Non-workforce always uses id.cisco.com
          return Promise.resolve('non-workforce' as const);
        },

        // Step 3: App type (options differ for Workforce Okta — API only)
        appType: ({ results }) => {
          if (results.provider === 'okta') {
            // Okta is ONLY for API services exposed via Mashery/Mulesoft
            p.note('Workforce Okta only supports API-to-API patterns (Mashery/Mulesoft).', 'Constraint');
            return Promise.resolve('api' as const);
          }
          return p.select({
            message: 'What type of application are you building?',
            options: [
              { value: 'web-app', label: 'Web App', hint: 'Server-rendered, confidential client' },
              { value: 'spa', label: 'SPA', hint: 'Single Page Application, runs in browser' },
              { value: 'api', label: 'API', hint: 'Machine-to-machine, no user login' },
              ...(results.audience === 'non-workforce'
                ? [{ value: 'native', label: 'Native App', hint: 'Desktop/mobile, non-http redirect' }]
                : []),
            ],
          });
        },

        // Step 4: Integration type (only for web-app)
        integration: ({ results }) => {
          if (results.appType !== 'web-app') return Promise.resolve(undefined);
          return p.select({
            message: 'Which integration protocol?',
            options: [
              { value: 'openid', label: 'OpenID Connect', hint: 'Recommended — token-based, modern' },
              { value: 'saml', label: 'SAML', hint: 'Legacy — use only if required by your IdP config' },
            ],
          });
        },

        // Step 5: API pattern (only for Okta API)
        apiPattern: ({ results }) => {
          if (results.provider !== 'okta') return Promise.resolve(undefined);
          return p.select({
            message: 'Which API gateway?',
            options: [
              { value: 'mashery', label: 'Mashery' },
              { value: 'mulesoft', label: 'Mulesoft' },
            ],
          });
        },

        // Step 6: Framework
        framework: () => p.select({
          message: 'Which framework?',
          options: [
            { value: 'sveltekit', label: 'SvelteKit', hint: 'Full implementation available' },
            { value: 'nextjs', label: 'Next.js', hint: 'Template stub — Phase 2' },
            { value: 'nuxt', label: 'Nuxt', hint: 'Template stub — Phase 2' },
            { value: 'python', label: 'Python (FastAPI/Flask)', hint: 'Template stub — Phase 2' },
            { value: 'ts-lib', label: 'Standalone TypeScript Library', hint: 'Template stub — Phase 2' },
          ],
        }),

        // Step 7: Optional credentials
        provideCredentials: () => p.confirm({
          message: 'Do you want to provide credentials now? (written to .env only)',
          initialValue: false,
        }),

        clientId: ({ results }) => {
          if (!results.provideCredentials) return Promise.resolve(undefined);
          return p.text({ message: 'CLIENT_ID:', placeholder: 'your-client-id' });
        },

        clientSecret: ({ results }) => {
          if (!results.provideCredentials) return Promise.resolve(undefined);
          return p.text({ message: 'CLIENT_SECRET:', placeholder: 'your-client-secret' });
        },

        // Step 8: Project name
        projectName: () => p.text({
          message: 'Project name:',
          placeholder: 'my-cisco-app',
          validate: (v) => v.trim().length === 0 ? 'Project name is required' : undefined,
        }),
      },
      {
        onCancel: () => {
          p.cancel('Setup cancelled.');
          process.exit(0);
        },
      }
    );

    // Build the AuthConfig from collected answers
    const partialConfig = {
      audience: answers.audience,
      provider: answers.provider,
      appType: answers.appType,
      integration: answers.integration,
      apiPattern: answers.apiPattern,
      framework: answers.framework as Framework,
      projectName: String(answers.projectName).trim(),
      credentials: answers.provideCredentials ? {
        clientId: answers.clientId ? String(answers.clientId) : undefined,
        clientSecret: answers.clientSecret ? String(answers.clientSecret) : undefined,
      } : undefined,
    };

    return { ...partialConfig, authFlow: deriveAuthFlow(partialConfig) };
  }
  ```

  **Notes on the group() pattern**:
  - When a step returns `Promise.resolve(undefined)`, clack skips showing that prompt entirely
  - `isCancel()` checks are replaced by the `onCancel` callback at the group level — handles CTRL+C for all prompts
  - `p.note()` is used to display informational text (e.g., Okta constraint) without asking a question

  **Must NOT do**:
  - Do NOT call `process.exit()` directly except in `onCancel` — let the caller handle post-prompt cleanup
  - Do NOT prompt for `discoveryUrl` or `tokenIntrospectionUrl` in prompts.ts — these are pre-filled from `CISCO_ENDPOINTS` in the scaffolder. Keep prompts minimal.
  - Do NOT display raw provider URLs in the CLI — internal endpoint details stay in config files

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Complex conditional logic, clack API usage, type inference from group results
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES (with Tasks 6, 7)
  - **Parallel Group**: Wave 2
  - **Blocks**: Tasks 8, 12
  - **Blocked By**: Tasks 1, 2, 3

  **References**:

  **Pattern References**:
  - `@clack/prompts` `group({ results })` API — see README at https://github.com/bombshell-dev/clack/tree/main/packages/prompts
  - Decision tree from spec: see project bootstrap prompt section "The Auth Decision Tree"
  - The `onCancel` callback pattern: `{ onCancel: () => { p.cancel(); process.exit(0); } }`

  **API References**:
  - `packages/cli/src/types.ts:AuthConfig` — the shape this function must return
  - `packages/cli/src/types.ts:deriveAuthFlow` — call this to compute `authFlow` from the collected answers
  - `packages/cli/src/types.ts:CISCO_ENDPOINTS` — reference for understanding which providers map to which

  **Acceptance Criteria**:
  - [ ] `collectAuthConfig()` returns `AuthConfig` typed correctly (tsc passes)
  - [ ] `authFlow` field on returned object is always one of the 4 canonical values
  - [ ] Workforce + Okta path forces `appType: 'api'` without showing the question
  - [ ] `integration` is only set when `appType === 'web-app'`
  - [ ] `credentials` is `undefined` when user declines credentials prompt

  **QA Scenarios**:

  ```
  Scenario: Decision tree compiles without errors
    Tool: Bash
    Steps:
      1. Run: cd packages/cli && bun x tsc --noEmit
      2. Assert exit code 0
      3. Assert zero "error TS" in output
    Expected Result: prompts.ts compiles cleanly with types.ts
    Evidence: .sisyphus/evidence/task-5-prompts-compile.txt

  Scenario: CTRL+C cancellation is handled gracefully
    Tool: interactive_bash (tmux)
    Preconditions: CLI binary built (or run via bun src/index.ts)
    Steps:
      1. tmux: new-session -d -s test-cancel
      2. send-keys: bun packages/cli/src/index.ts Enter
      3. Wait 500ms for intro to display
      4. send-keys: C-c (CTRL+C)
      5. Assert: session exits cleanly (no stack trace)
      6. Assert: output contains "Setup cancelled"
    Expected Result: Graceful exit with cancel message
    Evidence: .sisyphus/evidence/task-5-cancel-graceful.txt
  ```

  **Commit**: YES (Wave 2 group commit with Tasks 6, 7)
  - Message: `feat(cli): implement core CLI modules and shared templates`

 [x] 6. Template Substitution Engine

  **What to do**:
  Create `packages/cli/src/substitution.ts` — a pure, dependency-free substitution engine using `String.replace()` with `{{VARIABLE}}` delimiters.

  ```typescript
  import { readFileSync } from 'node:fs';
  import type { TemplateVars } from './types.js';

  /**
   * Replaces all {{KEY}} tokens in a template string with values from vars.
   * Throws if any {{KEY}} token in the template has no corresponding value in vars.
   */
  export function substituteVars(template: string, vars: TemplateVars): string {
    // Find all tokens first to validate completeness
    const tokens = [...template.matchAll(/\{\{([A-Z_]+)\}\}/g)].map(m => m[1]);
    const missing = tokens.filter(token => !(token in vars) || vars[token as keyof TemplateVars] === undefined);
    if (missing.length > 0) {
      throw new Error(`Missing substitution variables: ${missing.join(', ')}`);
    }

    return template.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => {
      return vars[key as keyof TemplateVars];
    });
  }

  /**
   * Reads a file and applies variable substitution. Returns the processed content.
   * Does NOT write to disk — caller is responsible for writing.
   */
  export function processTemplateFile(filePath: string, vars: TemplateVars): string {
    const content = readFileSync(filePath, 'utf8');
    return substituteVars(content, vars);
  }

  /**
   * Builds TemplateVars from an AuthConfig.
   * Centralizes the mapping from AuthConfig fields to substitution strings.
   */
  export function buildTemplateVars(config: AuthConfig): TemplateVars {
    // import AuthConfig, CISCO_ENDPOINTS from types.ts
    const endpoints = CISCO_ENDPOINTS[config.provider];
    return {
      PROJECT_NAME: config.projectName,
      CISCO_CLIENT_ID: config.credentials?.clientId ?? 'your-client-id',
      CISCO_CLIENT_SECRET: config.credentials?.clientSecret ?? 'your-client-secret',
      CISCO_DISCOVERY_URL: config.credentials?.discoveryUrl ?? endpoints.discoveryUrl,
      CISCO_TOKEN_URL: endpoints.tokenUrl,
      CISCO_AUTH_URL: endpoints.authUrl,
      CISCO_CALLBACK_PATH: '/auth/callback',
      CISCO_LOGOUT_PATH: '/auth/logout',
      AUDIENCE_LABEL: config.audience === 'workforce' ? 'Workforce' : 'Non-Workforce',
      PROVIDER_LABEL: config.provider === 'duo' ? 'Workforce DUO' : config.provider === 'okta' ? 'Workforce Okta' : 'Non-Workforce',
      FLOW_LABEL: config.authFlow,
      FRAMEWORK_LABEL: config.framework,
    };
  }
  ```

  **Must NOT do**:
  - Do NOT support `${var}` or `<%= var %>` syntax — only `{{VAR}}` with uppercase letters and underscores
  - Do NOT silently ignore missing variables — always throw with the list of missing keys
  - Do NOT add any npm dependencies for substitution — stdlib only

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Small pure functions, no external dependencies, well-defined interface
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES (with Tasks 5, 7)
  - **Parallel Group**: Wave 2
  - **Blocks**: Tasks 8, 13
  - **Blocked By**: Tasks 1, 2, 3

  **References**:

  **API References**:
  - `packages/cli/src/types.ts:TemplateVars` — the exact keys this function must handle
  - `packages/cli/src/types.ts:AuthConfig` — input type for `buildTemplateVars`
  - `packages/cli/src/types.ts:CISCO_ENDPOINTS` — used in `buildTemplateVars` to resolve provider URLs

  **Acceptance Criteria**:
  - [ ] `substituteVars('Hello {{PROJECT_NAME}}', vars)` returns `'Hello my-app'` when `vars.PROJECT_NAME = 'my-app'`
  - [ ] `substituteVars('{{MISSING_VAR}}', vars)` throws `Error` with message containing `'MISSING_VAR'`
  - [ ] `processTemplateFile` reads a file and returns substituted content
  - [ ] `buildTemplateVars` returns an object satisfying the full `TemplateVars` interface

  **QA Scenarios**:

  ```
  Scenario: substituteVars happy path
    Tool: Bash
    Steps:
      1. Run: bun -e "
        import { substituteVars } from './packages/cli/src/substitution.ts';
        const result = substituteVars('Project: {{PROJECT_NAME}} — flow: {{FLOW_LABEL}}', {
          PROJECT_NAME: 'test-app', FLOW_LABEL: 'auth-code-server',
          CISCO_CLIENT_ID: 'x', CISCO_CLIENT_SECRET: 'x', CISCO_DISCOVERY_URL: 'x',
          CISCO_TOKEN_URL: 'x', CISCO_AUTH_URL: 'x', CISCO_CALLBACK_PATH: '/auth/callback',
          CISCO_LOGOUT_PATH: '/auth/logout', AUDIENCE_LABEL: 'Workforce',
          PROVIDER_LABEL: 'DUO', FRAMEWORK_LABEL: 'sveltekit'
        });
        console.assert(result === 'Project: test-app — flow: auth-code-server');
        console.log('PASS');
      "
      2. Assert output is "PASS"
    Expected Result: Substitution succeeds
    Evidence: .sisyphus/evidence/task-6-sub-happy.txt

  Scenario: substituteVars throws on missing variable
    Tool: Bash
    Steps:
      1. Run: bun -e "
        import { substituteVars } from './packages/cli/src/substitution.ts';
        try {
          substituteVars('{{MISSING_KEY}}', {} as any);
          console.log('FAIL — should have thrown');
        } catch (e) {
          console.assert(e.message.includes('MISSING_KEY'));
          console.log('PASS');
        }
      "
      2. Assert output is "PASS"
    Expected Result: Error thrown with missing key in message
    Evidence: .sisyphus/evidence/task-6-sub-missing.txt
  ```

  **Commit**: YES (Wave 2 group commit with Tasks 5, 7)
  - Message: `feat(cli): implement core CLI modules and shared templates`

 [x] 7. Shared Templates

  **What to do**:
  Create the shared template files in `packages/cli/templates/shared/`. These files contain `{{VARIABLE}}` placeholders and are processed by the substitution engine before being written to the output project.

  **File: `packages/cli/templates/shared/.env.example`**:
  ```
  # Cisco Auth Configuration
  # Generated by create-cisco-authkit — {{FLOW_LABEL}} flow

  # Application credentials (get these from CCI: https://cci.cisco.com)
  CISCO_CLIENT_ID={{CISCO_CLIENT_ID}}
  CISCO_CLIENT_SECRET={{CISCO_CLIENT_SECRET}}

  # OpenID Connect discovery endpoint
  CISCO_DISCOVERY_URL={{CISCO_DISCOVERY_URL}}

  # Derived endpoints (auto-populated from CISCO_DISCOVERY_URL at runtime)
  # CISCO_TOKEN_URL={{CISCO_TOKEN_URL}}
  # CISCO_AUTH_URL={{CISCO_AUTH_URL}}

  # Callback paths
  CISCO_CALLBACK_PATH={{CISCO_CALLBACK_PATH}}
  CISCO_LOGOUT_PATH={{CISCO_LOGOUT_PATH}}
  ```

  **File: `packages/cli/templates/shared/cisco-auth.config.ts`**:
  ```typescript
  // cisco-auth.config.ts
  // Generated by create-cisco-authkit — {{FLOW_LABEL}} flow for {{FRAMEWORK_LABEL}}
  // DO NOT commit credentials to source control

  export const ciscoAuthConfig = {
    audience: '{{AUDIENCE_LABEL}}' as const,
    provider: '{{PROVIDER_LABEL}}' as const,
    flow: '{{FLOW_LABEL}}' as const,

    // Endpoints — pre-filled based on your provider selection
    discoveryUrl: process.env.CISCO_DISCOVERY_URL ?? '{{CISCO_DISCOVERY_URL}}',
    tokenUrl: '{{CISCO_TOKEN_URL}}',
    authUrl: '{{CISCO_AUTH_URL}}',

    // Callback routes
    callbackPath: '{{CISCO_CALLBACK_PATH}}',
    logoutPath: '{{CISCO_LOGOUT_PATH}}',

    // Session configuration
    sessionCookieName: 'cisco_session',
    sessionMaxAge: 60 * 60 * 8, // 8 hours in seconds
  } as const;

  export type CiscoAuthConfig = typeof ciscoAuthConfig;
  ```

  **File: `packages/cli/templates/shared/AUTH.md`**:
  ```markdown
  # Auth Setup — {{PROJECT_NAME}}

  ## What You Chose

  - **Audience**: {{AUDIENCE_LABEL}}
  - **Provider**: {{PROVIDER_LABEL}}
  - **Auth Flow**: {{FLOW_LABEL}}
  - **Framework**: {{FRAMEWORK_LABEL}}

  ## Step 1: Register Your App in CCI

  1. Go to [CCI (Cisco Cloud Identity)](https://cci.cisco.com) and sign in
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
  CISCO_CLIENT_ID=<your-client-id-from-cci>
  CISCO_CLIENT_SECRET=<your-client-secret-from-cci>
  CISCO_DISCOVERY_URL={{CISCO_DISCOVERY_URL}}
  ```

  > **Security**: Never commit `.env` to version control. It is gitignored by default.

  ## Step 3: How Auth Works in This App

  1. User visits any protected route → redirected to `/auth/login`
  2. `/auth/login` redirects to `{{CISCO_AUTH_URL}}`
  3. User authenticates with {{PROVIDER_LABEL}}
  4. Provider redirects to `{{CISCO_CALLBACK_PATH}}` with an authorization code
  5. Server exchanges the code for tokens at `{{CISCO_TOKEN_URL}}`
  6. Session cookie is set → user is authenticated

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
  | `CISCO_CLIENT_ID` | Yes | OAuth client ID from CCI |
  | `CISCO_CLIENT_SECRET` | Yes | OAuth client secret from CCI |
  | `CISCO_DISCOVERY_URL` | Yes | OIDC discovery endpoint |
  | `CISCO_CALLBACK_PATH` | No | Default: `{{CISCO_CALLBACK_PATH}}` |
  | `CISCO_LOGOUT_PATH` | No | Default: `{{CISCO_LOGOUT_PATH}}` |
  ```

  **File: `packages/cli/templates/shared/.gitignore`**:
  Standard Node.js gitignore covering: `.env`, `node_modules/`, `dist/`, `.svelte-kit/`, `.next/`, `.nuxt/`, `*.tsbuildinfo`

  **Must NOT do**:
  - Do NOT put real endpoint URLs or credentials in these template files — they are `{{VARIABLE}}` placeholders that get substituted at scaffold time
  - Do NOT add SvelteKit-specific content to shared templates — shared means truly cross-framework
  - Do NOT make AUTH.md verbose — keep it actionable, under 100 lines

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Requires understanding of all 4 auth flows, all 5 frameworks, and crafting a clear, accurate developer guide
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES (with Tasks 5, 6)
  - **Parallel Group**: Wave 2
  - **Blocks**: Task 8
  - **Blocked By**: Tasks 1, 2, 3

  **References**:

  **API References**:
  - `packages/cli/src/types.ts:TemplateVars` — every `{{VARIABLE}}` in these files must correspond to a key in `TemplateVars`
  - `packages/cli/src/substitution.ts:buildTemplateVars` — confirms which vars are available and how they're populated
  - `packages/cli/src/types.ts:CISCO_ENDPOINTS` — the actual URL values that will be substituted

  **Acceptance Criteria**:
  - [ ] Every `{{VARIABLE}}` in all shared template files is a valid key in `TemplateVars` interface
  - [ ] `packages/cli/templates/shared/.env.example` does NOT contain any real credential values
  - [ ] `packages/cli/templates/shared/AUTH.md` correctly describes the auth flow steps for `auth-code-server`
  - [ ] `packages/cli/templates/shared/.gitignore` includes `.env` (not `.env.example`)

  **QA Scenarios**:

  ```
  Scenario: All template variables are valid TemplateVars keys
    Tool: Bash
    Steps:
      1. Run: grep -oh '{{[A-Z_]*}}' packages/cli/templates/shared/* | sort -u
      2. Compare extracted keys against TemplateVars interface keys in types.ts
      3. Assert: zero unrecognized keys
    Expected Result: All {{VAR}} tokens match TemplateVars keys
    Evidence: .sisyphus/evidence/task-7-template-vars-valid.txt

  Scenario: No hardcoded credentials in shared templates
    Tool: Bash
    Steps:
      1. Run: grep -rn 'clientId\|clientSecret\|CLIENT_ID\s*=\s*[^{]' packages/cli/templates/shared/
      2. Assert: zero matches (only {{}} placeholders allowed)
    Expected Result: No hardcoded credentials
    Evidence: .sisyphus/evidence/task-7-no-hardcoded-creds.txt
  ```

  **Commit**: YES (Wave 2 group commit with Tasks 5, 6)
  - Message: `feat(cli): implement core CLI modules and shared templates`

 [x] 8. Scaffolder Orchestrator

  **What to do**:
  Create `packages/cli/src/scaffolder.ts` — the module that orchestrates file generation. It takes an `AuthConfig`, resolves template paths, copies files, applies substitution, and generates the output project.

  ```typescript
  import { cpSync, mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
  import { join, resolve, dirname } from 'node:path';
  import { fileURLToPath } from 'node:url';
  import { processTemplateFile, buildTemplateVars } from './substitution.js';
  import type { AuthConfig, ScaffoldOptions } from './types.js';

  // Resolve the templates directory relative to this compiled file
  const TEMPLATES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'templates');

  /**
   * Returns the template directory paths for a given AuthConfig.
   * Two-axis architecture: auth-flow template + framework wiring template.
   */
  export function resolveTemplatePaths(config: AuthConfig): {
    authFlowDir: string;
    frameworkWiringDir: string;
    sharedDir: string;
  } {
    return {
      authFlowDir: join(TEMPLATES_DIR, 'auth-flows', config.authFlow),
      frameworkWiringDir: join(TEMPLATES_DIR, 'framework-wiring', config.framework),
      sharedDir: join(TEMPLATES_DIR, 'shared'),
    };
  }

  /**
   * Copies a template directory to the destination, applying string substitution
   * to files with .ts, .js, .svelte, .md, .env.example, .json extensions.
   * Non-template files (binary, etc.) are copied as-is.
   */
  function copyTemplateDir(
    srcDir: string,
    destDir: string,
    vars: ReturnType<typeof buildTemplateVars>,
    substitutedExtensions = ['.ts', '.js', '.svelte', '.md', '.env', '.json', '.yaml', '.toml'],
  ): void {
    cpSync(srcDir, destDir, {
      recursive: true,
      filter: (src) => {
        // Skip .gitkeep stub files
        return !src.endsWith('.gitkeep');
      },
    });
    // After copy, apply substitution to text files
    const applySubstitution = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const fullPath = join(dir, entry.name);
        if (entry.isDirectory()) {
          applySubstitution(fullPath);
        } else if (substitutedExtensions.some(ext => entry.name.endsWith(ext)) || entry.name.startsWith('.env')) {
          const substituted = processTemplateFile(fullPath, vars);
          writeFileSync(fullPath, substituted, 'utf8');
        }
      }
    };
    applySubstitution(destDir);
  }

  /**
   * Generates package.json for the scaffolded project by merging the framework
   * template with the user-supplied project name.
   */
  function generatePackageJson(config: AuthConfig, destDir: string): void {
    const templatePkgPath = join(TEMPLATES_DIR, 'framework-wiring', config.framework, 'package.json.tpl');
    const content = processTemplateFile(templatePkgPath, buildTemplateVars(config));
    writeFileSync(join(destDir, 'package.json'), content, 'utf8');
  }

  /**
   * Generates .env (with actual values) when credentials were provided.
   * Only called when config.credentials is defined.
   */
  function generateDotEnv(config: AuthConfig, destDir: string): void {
    if (!config.credentials) return;
    const vars = buildTemplateVars(config);
    const content = [
      `CISCO_CLIENT_ID=${vars.CISCO_CLIENT_ID}`,
      `CISCO_CLIENT_SECRET=${vars.CISCO_CLIENT_SECRET}`,
      `CISCO_DISCOVERY_URL=${vars.CISCO_DISCOVERY_URL}`,
      `CISCO_CALLBACK_PATH=${vars.CISCO_CALLBACK_PATH}`,
      `CISCO_LOGOUT_PATH=${vars.CISCO_LOGOUT_PATH}`,
    ].join('\n') + '\n';
    writeFileSync(join(destDir, '.env'), content, 'utf8');
  }

  /**
   * Main scaffold function. Creates the output project directory and populates it.
   */
  export async function scaffold(options: ScaffoldOptions): Promise<void> {
    const { config, destDir, overwrite } = options;
    const absDestDir = resolve(destDir);

    // Create destination directory
    mkdirSync(absDestDir, { recursive: true });

    const templatePaths = resolveTemplatePaths(config);
    const vars = buildTemplateVars(config);

    // 1. Copy shared templates (env.example, AUTH.md, cisco-auth.config.ts, .gitignore)
    copyTemplateDir(templatePaths.sharedDir, absDestDir, vars);

    // 2. Copy framework wiring (hooks, routes, lib — framework-specific boilerplate)
    copyTemplateDir(templatePaths.frameworkWiringDir, absDestDir, vars);

    // 3. Copy auth flow template (pure auth logic file, placed in correct src/ location)
    const authFlowDestDir = join(absDestDir, 'src', 'lib', 'server', 'auth-flows');
    copyTemplateDir(templatePaths.authFlowDir, authFlowDestDir, vars);

    // 4. Generate package.json from template
    generatePackageJson(config, absDestDir);

    // 5. Write .env file if credentials were provided
    generateDotEnv(config, absDestDir);
  }

  /**
   * Checks if a directory exists and is non-empty.
   */
  export function directoryExists(dirPath: string): boolean {
    if (!existsSync(dirPath)) return false;
    const entries = readdirSync(dirPath);
    return entries.length > 0;
  }
  ```

  **Must NOT do**:
  - Do NOT write credentials to any file other than `.env`
  - Do NOT apply substitution to binary files (images, fonts, etc.)
  - Do NOT catch and swallow errors — let them propagate to the CLI entrypoint for display
  - Do NOT use `fs.promises` (async) for the copy operations — `cpSync` is synchronous and simpler for CLI use

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Orchestration logic with file system operations, template path resolution, and the security-critical .env generation
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES (with Tasks 9, 10)
  - **Parallel Group**: Wave 3
  - **Blocks**: Tasks 12, 14
  - **Blocked By**: Tasks 5, 6, 7

  **References**:

  **Pattern References**:
  - `create-svelte` scaffolder pattern (from research): uses `fs.cpSync` for static files, `writeFileSync` for substituted files
  - `packages/cli/src/substitution.ts:processTemplateFile` — how each text file gets substituted
  - `packages/cli/src/substitution.ts:buildTemplateVars` — how `AuthConfig` becomes `TemplateVars`

  **API References**:
  - `packages/cli/src/types.ts:ScaffoldOptions` — input contract
  - `packages/cli/src/types.ts:AuthConfig` — drives template path resolution
  - `packages/cli/src/types.ts:AuthFlow` — used to look up `auth-flows/{authFlow}/` directory

  **Acceptance Criteria**:
  - [ ] `resolveTemplatePaths` returns correct paths for each `authFlow` × `framework` combination
  - [ ] `scaffold()` creates all expected files in `destDir`
  - [ ] `.env` is only created when `config.credentials` is defined
  - [ ] No credential values appear in any file other than `.env`
  - [ ] `directoryExists()` returns `true` for non-empty dirs, `false` for missing/empty

  **QA Scenarios**:

  ```
  Scenario: scaffold creates expected SvelteKit project structure
    Tool: Bash
    Preconditions: Templates in place (Tasks 9, 10 complete)
    Steps:
      1. Run: bun -e "
        import { scaffold } from './packages/cli/src/scaffolder.ts';
        await scaffold({
          config: { audience: 'workforce', provider: 'duo', appType: 'web-app',
            integration: 'openid', authFlow: 'auth-code-server', framework: 'sveltekit',
            projectName: 'test-app' },
          destDir: '/tmp/test-scaffold-output',
          overwrite: true
        });
        console.log('DONE');
      "
      2. Assert: /tmp/test-scaffold-output/src/hooks.server.ts exists
      3. Assert: /tmp/test-scaffold-output/src/lib/server/auth.ts exists
      4. Assert: /tmp/test-scaffold-output/src/routes/auth/login/+server.ts exists
      5. Assert: /tmp/test-scaffold-output/.env.example exists
      6. Assert: /tmp/test-scaffold-output/.env does NOT exist (no credentials provided)
      7. Assert: /tmp/test-scaffold-output/AUTH.md contains "Workforce"
    Expected Result: All 6 expected files generated correctly
    Evidence: .sisyphus/evidence/task-8-scaffold-output.txt

  Scenario: Credentials written ONLY to .env, not source files
    Tool: Bash
    Steps:
      1. Run scaffold with credentials: { clientId: 'test-id', clientSecret: 'test-secret' }
      2. Assert: /tmp/test-scaffold-creds/.env exists and contains "CISCO_CLIENT_ID=test-id"
      3. Assert: grep -r 'test-id' /tmp/test-scaffold-creds/src/ returns zero matches
    Expected Result: Credentials appear ONLY in .env, NEVER in .ts files
    Evidence: .sisyphus/evidence/task-8-creds-isolation.txt
  ```

  **Commit**: YES (Wave 3 group commit with Tasks 9, 10)
  - Message: `feat(cli): add scaffolder and SvelteKit auth templates`

 [x] 9. auth-code-server Auth Flow Template

  **What to do**:
  Create `packages/cli/templates/auth-flows/auth-code-server/oidc-flow.ts` — a pure TypeScript file containing the Authorization Code flow logic for confidential clients. This file will be copied to `src/lib/server/auth-flows/` in the generated project.

  This is REAL auth code, not pseudocode. It must be production-quality.

  ```typescript
  // oidc-flow.ts
  // Authorization Code Flow — Confidential Client (server-side web app)
  // Uses CLIENT_SECRET — NOT for use in browser/SPA contexts

  export interface OidcConfig {
    clientId: string;
    clientSecret: string;
    discoveryUrl: string;
    tokenUrl: string;
    authUrl: string;
    callbackUrl: string;
    scopes: string[];
  }

  export interface TokenResponse {
    access_token: string;
    token_type: string;
    expires_in: number;
    refresh_token?: string;
    id_token?: string;
    scope: string;
  }

  export interface IntrospectionResponse {
    active: boolean;
    sub?: string;
    username?: string;
    email?: string;
    exp?: number;
    iat?: number;
    scope?: string;
  }

  export interface UserInfo {
    sub: string;
    name?: string;
    email?: string;
    preferred_username?: string;
    groups?: string[];
  }

  /**
   * Builds the authorization URL to redirect the user to for authentication.
   * Generates a random state parameter for CSRF protection.
   */
  export function buildAuthorizationUrl(
    config: OidcConfig,
    state: string,
    redirectUri: string,
  ): string {
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: config.clientId,
      redirect_uri: redirectUri,
      scope: config.scopes.join(' '),
      state,
    });
    return `${config.authUrl}?${params.toString()}`;
  }

  /**
   * Exchanges an authorization code for tokens.
   * Uses HTTP Basic auth (client_id:client_secret) as per RFC 6749.
   */
  export async function exchangeCodeForTokens(
    code: string,
    redirectUri: string,
    config: OidcConfig,
  ): Promise<TokenResponse> {
    const credentials = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64');

    const response = await fetch(config.tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': `Basic ${credentials}`,
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
      }).toString(),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`Token exchange failed (${response.status}): ${errorBody}`);
    }

    return response.json() as Promise<TokenResponse>;
  }

  /**
   * Introspects a token to validate it and get associated user info.
   * Returns active:false if the token is expired or invalid.
   */
  export async function introspectToken(
    token: string,
    config: OidcConfig,
  ): Promise<IntrospectionResponse> {
    // Derive introspection URL from token URL (Okta/Cisco pattern)
    const introspectionUrl = config.tokenUrl.replace('/token', '/introspect');
    const credentials = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64');

    const response = await fetch(introspectionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': `Basic ${credentials}`,
      },
      body: new URLSearchParams({ token, token_type_hint: 'access_token' }).toString(),
    });

    if (!response.ok) {
      // Return inactive rather than throw — callers should treat introspection failures as unauthenticated
      return { active: false };
    }

    return response.json() as Promise<IntrospectionResponse>;
  }

  /**
   * Refreshes an access token using a refresh token.
   */
  export async function refreshAccessToken(
    refreshToken: string,
    config: OidcConfig,
  ): Promise<TokenResponse> {
    const credentials = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64');

    const response = await fetch(config.tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': `Basic ${credentials}`,
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }).toString(),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`Token refresh failed (${response.status}): ${errorBody}`);
    }

    return response.json() as Promise<TokenResponse>;
  }
  ```

  **Note**: This template file does NOT contain `{{VARIABLE}}` placeholders — it is a static TypeScript file that gets copied as-is to the generated project. The configuration values come from environment variables at runtime (via `cisco-auth.config.ts`). This follows the spec's principle: no hardcoded credentials in source code.

  **Must NOT do**:
  - Do NOT add PKCE parameters (`code_challenge`, `code_verifier`) — this is the confidential client flow
  - Do NOT import from `@cisco/authkit-core` — templates are self-contained for Phase 1
  - Do NOT add hardcoded endpoint URLs — the caller passes `config` from environment variables
  - Do NOT catch errors silently — throw with descriptive messages

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: OAuth 2.0 protocol implementation requiring correct HTTP auth headers, RFC 6749 compliance, and proper error handling
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES (with Tasks 8, 10)
  - **Parallel Group**: Wave 3
  - **Blocks**: Tasks 10, 14
  - **Blocked By**: Tasks 1, 2, 3

  **References**:

  **Pattern References**:
  - Python example in spec: `base64.b64encode(f'{client_id}:{client_secret}')` — same HTTP Basic auth pattern, mirrored in TypeScript
  - RFC 6749 §4.1: Authorization Code Grant — the protocol this implements
  - Cisco Python example confirms token endpoint: `https://id.cisco.com/oauth2/default/v1/token`

  **External References**:
  - Okta/Cisco token endpoint pattern: `{issuer}/v1/token` → introspect at `{issuer}/v1/introspect`
  - `fetch()` is available natively in Node 18+ and Bun — no node-fetch needed

  **Acceptance Criteria**:
  - [ ] `buildAuthorizationUrl` produces a URL with `response_type=code`, `client_id`, `redirect_uri`, `scope`, `state` params
  - [ ] `exchangeCodeForTokens` sends POST with `Authorization: Basic {base64(id:secret)}` and `grant_type=authorization_code`
  - [ ] `introspectToken` sends to `.../introspect` endpoint and returns `{ active: false }` on non-200 response (no throw)
  - [ ] `refreshAccessToken` sends `grant_type=refresh_token` with Basic auth
  - [ ] The file compiles cleanly with `bun x tsc --noEmit`

  **QA Scenarios**:

  ```
  Scenario: buildAuthorizationUrl produces correct URL
    Tool: Bash
    Steps:
      1. Run: bun -e "
        import { buildAuthorizationUrl } from './packages/cli/templates/auth-flows/auth-code-server/oidc-flow.ts';
        const url = buildAuthorizationUrl(
          { clientId: 'cid', clientSecret: 'cs', discoveryUrl: '', tokenUrl: '',
            authUrl: 'https://auth.example.com/authorize', callbackUrl: '', scopes: ['openid','profile'] },
          'test-state-123',
          'https://myapp.com/callback'
        );
        const parsed = new URL(url);
        console.assert(parsed.searchParams.get('response_type') === 'code');
        console.assert(parsed.searchParams.get('state') === 'test-state-123');
        console.assert(parsed.searchParams.get('scope') === 'openid profile');
        console.log('PASS');
      "
      2. Assert output is "PASS"
    Expected Result: Authorization URL has correct OAuth2 params
    Evidence: .sisyphus/evidence/task-9-auth-url.txt

  Scenario: oidc-flow.ts type-checks cleanly
    Tool: Bash
    Steps:
      1. Run: bun x tsc --noEmit packages/cli/templates/auth-flows/auth-code-server/oidc-flow.ts
      2. Assert exit code 0
    Expected Result: Zero TypeScript errors
    Evidence: .sisyphus/evidence/task-9-typecheck.txt
  ```

  **Commit**: YES (Wave 3 group commit with Tasks 8, 10)
  - Message: `feat(cli): add scaffolder and SvelteKit auth templates`

 [x] 10. SvelteKit Framework Wiring Templates

  **What to do**:
  Create all files in `packages/cli/templates/framework-wiring/sveltekit/`. These form the SvelteKit-specific wiring that integrates `oidc-flow.ts` (from Task 9) into the SvelteKit server hooks and route system.

  **File list** (all real SvelteKit code, static files except `package.json.tpl`):

  - `src/hooks.server.ts` — SvelteKit `handle()` function that validates sessions on every request and populates `event.locals.user`
  - `src/lib/server/auth.ts` — High-level auth helpers (`requireAuth`, `createSession`, `clearSession`, `validateSession`) that wrap `oidc-flow.ts` functions
  - `src/routes/auth/login/+server.ts` — GET handler that generates state, sets state cookie, redirects to Cisco auth URL
  - `src/routes/auth/callback/+server.ts` — GET handler that validates state, exchanges code for tokens, creates session
  - `src/routes/auth/logout/+server.ts` — GET handler that clears session cookie and redirects to `/`
  - `src/routes/+page.server.ts` — Example protected route using `requireAuth()`
  - `package.json.tpl` — Template for the generated project's package.json (has `{{PROJECT_NAME}}` placeholder)
  - `svelte.config.js` — Standard SvelteKit adapter config
  - `tsconfig.json` — SvelteKit TypeScript config

  **Critical security requirements for all route handlers**:
  - All session cookies: `httpOnly: true, secure: import.meta.env.PROD, sameSite: 'strict', path: '/'`
  - State cookie for CSRF: `httpOnly: true, maxAge: 300` (5 min TTL)
  - Session cookie: `maxAge: 60 * 60 * 8` (8h TTL, matches `cisco-auth.config.ts`)

  **`src/hooks.server.ts` pattern**:
  ```typescript
  import type { Handle } from '@sveltejs/kit';
  import { validateSession } from '$lib/server/auth';

  export const handle: Handle = async ({ event, resolve }) => {
    const sessionId = event.cookies.get('cisco_session');
    if (sessionId) {
      const user = await validateSession(sessionId);
      if (user) event.locals.user = user;
    }
    return resolve(event);
  };
  ```

  **`src/lib/server/auth.ts` pattern**:
  ```typescript
  import { redirect } from '@sveltejs/kit';
  import { CLIENT_ID, CLIENT_SECRET, CISCO_DISCOVERY_URL } from '$env/static/private';
  import {
    buildAuthorizationUrl, exchangeCodeForTokens, introspectToken,
    type OidcConfig, type TokenResponse
  } from './auth-flows/oidc-flow.js';
  import type { RequestEvent } from '@sveltejs/kit';

  const oidcConfig: OidcConfig = {
    clientId: CLIENT_ID,
    clientSecret: CLIENT_SECRET,
    discoveryUrl: CISCO_DISCOVERY_URL,
    tokenUrl: '{{CISCO_TOKEN_URL}}',
    authUrl: '{{CISCO_AUTH_URL}}',
    callbackUrl: '',  // Set dynamically from request URL
    scopes: ['openid', 'profile', 'email'],
  };

  export async function requireAuth(event: RequestEvent) {
    const user = event.locals.user;
    if (!user) throw redirect(302, '/auth/login');
    return user;
  }

  export async function validateSession(sessionId: string) {
    // In Phase 1: store tokens in encrypted session cookie
    // Phase 2: extract to @cisco/authkit-core with proper session store
    try {
      const sessionData = JSON.parse(
        Buffer.from(sessionId, 'base64').toString('utf8')
      );
      const introspection = await introspectToken(sessionData.accessToken, oidcConfig);
      if (!introspection.active) return null;
      return { sub: introspection.sub, email: introspection.email, username: introspection.username };
    } catch {
      return null;
    }
  }

  export async function createSession(cookies: RequestEvent['cookies'], tokens: TokenResponse, callbackUrl: string) {
    const sessionData = Buffer.from(JSON.stringify({
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresAt: Date.now() + (tokens.expires_in * 1000),
    })).toString('base64');

    cookies.set('cisco_session', sessionData, {
      httpOnly: true,
      secure: import.meta.env.PROD,
      sameSite: 'strict',
      path: '/',
      maxAge: 60 * 60 * 8,
    });
  }

  export function clearSession(cookies: RequestEvent['cookies']) {
    cookies.delete('cisco_session', { path: '/' });
  }

  export { buildAuthorizationUrl, oidcConfig };
  ```

  **`package.json.tpl`** (note `{{PROJECT_NAME}}` placeholder):
  ```json
  {
    "name": "{{PROJECT_NAME}}",
    "version": "0.0.1",
    "private": true,
    "type": "module",
    "scripts": {
      "dev": "vite dev",
      "build": "vite build",
      "preview": "vite preview",
      "check": "svelte-kit sync && svelte-check --tsconfig ./tsconfig.json"
    },
    "devDependencies": {
      "@sveltejs/adapter-auto": "^3.0.0",
      "@sveltejs/kit": "^2.0.0",
      "@sveltejs/vite-plugin-svelte": "^3.0.0",
      "svelte": "^4.0.0",
      "svelte-check": "^3.6.0",
      "typescript": "^5.0.0",
      "vite": "^5.0.0"
    }
  }
  ```

  **Note on `{{CISCO_TOKEN_URL}}` and `{{CISCO_AUTH_URL}}` in `auth.ts`**: These two placeholders remain in the framework-wiring template because the wiring layer needs the actual endpoint values. The substitution engine processes `auth.ts` during scaffolding (it has a `.ts` extension).

  **Must NOT do**:
  - Do NOT use `$env/dynamic/private` — use `$env/static/private` for type-safe build-time env var access
  - Do NOT store tokens in localStorage — server-side session cookies only
  - Do NOT set `secure: true` unconditionally — use `import.meta.env.PROD` so localhost dev works
  - Do NOT implement token refresh in Phase 1 — simple introspect-per-request is sufficient (note this as a Phase 2 improvement in a code comment)

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: SvelteKit-specific APIs, OAuth flow integration, secure cookie handling
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES (with Tasks 8 — scaffolder doesn't require templates to exist)
  - **Parallel Group**: Wave 3
  - **Blocks**: Tasks 11, 14
  - **Blocked By**: Task 9 (auth.ts imports from oidc-flow.ts, so oidc-flow.ts types must exist)

  **References**:

  **Pattern References**:
  - SvelteKit official auth pattern: `handle()` → `event.locals` → `+page.server.ts` (from Metis research)
  - SvelteKit `$env/static/private`: https://kit.svelte.dev/docs/modules#$env-static-private
  - Cookie security flags: `httpOnly`, `secure: import.meta.env.PROD`, `sameSite: 'strict'` — resolved in Metis review

  **API References**:
  - `packages/cli/templates/auth-flows/auth-code-server/oidc-flow.ts` — the auth functions this wiring calls
  - `packages/cli/templates/shared/cisco-auth.config.ts` — provides the `oidcConfig` values at runtime
  - `packages/cli/src/types.ts:TemplateVars` — the `{{CISCO_TOKEN_URL}}` and `{{CISCO_AUTH_URL}}` vars in auth.ts

  **Acceptance Criteria**:
  - [ ] All 9 files listed above exist in `templates/framework-wiring/sveltekit/`
  - [ ] `hooks.server.ts` exports `handle` conforming to SvelteKit `Handle` type
  - [ ] `auth.ts` exports `requireAuth`, `validateSession`, `createSession`, `clearSession`
  - [ ] All `cookies.set()` calls include `httpOnly: true` and `secure: import.meta.env.PROD`
  - [ ] `package.json.tpl` contains `{{PROJECT_NAME}}` placeholder

  **QA Scenarios**:

  ```
  Scenario: All secure cookie flags present
    Tool: Bash
    Steps:
      1. Run: grep -n 'cookies.set' packages/cli/templates/framework-wiring/sveltekit/src/**/*.ts
      2. For each cookies.set call, assert: httpOnly: true is present
      3. For each cookies.set call, assert: secure: import.meta.env.PROD is present
      4. For each cookies.set call, assert: sameSite: 'strict' is present
    Expected Result: All cookie-setting code has required security flags
    Evidence: .sisyphus/evidence/task-10-cookie-security.txt

  Scenario: No CLIENT_SECRET references in client-accessible code
    Tool: Bash
    Steps:
      1. Run: grep -rn 'CLIENT_SECRET\|clientSecret' packages/cli/templates/framework-wiring/sveltekit/src/routes/
      2. Assert: zero matches (secrets must stay in lib/server/, not routes/)
    Expected Result: No secret access in route handlers
    Evidence: .sisyphus/evidence/task-10-no-secret-in-routes.txt
  ```

  **Commit**: YES (Wave 3 group commit with Tasks 8, 9)
  - Message: `feat(cli): add scaffolder and SvelteKit auth templates`

 [x] 11. Stub Templates for Other Auth Flows and Frameworks

  **What to do**:
  Create minimal stub files for all unimplemented template combinations. Stubs allow the scaffolder to run without errors for all decision tree paths in Phase 1 (though the output will be minimal).

  **Auth flow stubs** (create a single stub file per flow):
  - `packages/cli/templates/auth-flows/auth-code-pkce/pkce-flow.ts` — stub: `// TODO Phase 2: PKCE flow for SPA (public client)`
  - `packages/cli/templates/auth-flows/client-credentials/credentials-flow.ts` — stub: `// TODO Phase 2: Client credentials for machine-to-machine auth`
  - `packages/cli/templates/auth-flows/saml/saml-flow.ts` — stub: `// TODO Phase 2: SAML SP flow`

  **Framework wiring stubs** (create a minimal directory structure with a README per framework):
  - `packages/cli/templates/framework-wiring/nextjs/README.md` — "Phase 2: Next.js template coming soon"
  - `packages/cli/templates/framework-wiring/nuxt/README.md` — "Phase 2: Nuxt template coming soon"
  - `packages/cli/templates/framework-wiring/python/README.md` — "Phase 2: Python FastAPI/Flask template coming soon"
  - `packages/cli/templates/framework-wiring/ts-lib/README.md` — "Phase 2: Standalone TS library template coming soon"
  - `packages/cli/templates/framework-wiring/nextjs/package.json.tpl` — minimal stub with `{{PROJECT_NAME}}`
  - `packages/cli/templates/framework-wiring/nuxt/package.json.tpl` — minimal stub
  - `packages/cli/templates/framework-wiring/python/pyproject.toml` — minimal stub
  - `packages/cli/templates/framework-wiring/ts-lib/package.json.tpl` — minimal stub

  Also update the scaffolder or CLI entrypoint to display a notice when a stub framework is selected: `"Note: [framework] template is a Phase 2 stub. Auth wiring is a placeholder."`

  **Must NOT do**:
  - Do NOT implement auth logic in these stubs — they are placeholders only
  - Do NOT leave the scaffolder crashing on stub selections — it should complete gracefully with placeholder files

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Creating placeholder files with minimal content
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES (with Tasks 12, 13)
  - **Parallel Group**: Wave 4
  - **Blocks**: Task 15
  - **Blocked By**: Tasks 9, 10

  **References**:
  - `packages/cli/src/types.ts:Framework` — the 5 framework values; all need a template dir
  - `packages/cli/src/types.ts:AuthFlow` — the 4 auth flow values; all need a template dir

  **Acceptance Criteria**:
  - [ ] `templates/auth-flows/` has 4 subdirectories (auth-code-server, auth-code-pkce, client-credentials, saml)
  - [ ] `templates/framework-wiring/` has 5 subdirectories (sveltekit, nextjs, nuxt, python, ts-lib)
  - [ ] Each stub dir has at least one file (prevents `cpSync` errors on empty dirs)
  - [ ] All stub `package.json.tpl` files contain `{{PROJECT_NAME}}` placeholder

  **QA Scenarios**:

  ```
  Scenario: All template directories exist
    Tool: Bash
    Steps:
      1. Run: ls packages/cli/templates/auth-flows/
      2. Assert: output contains auth-code-server, auth-code-pkce, client-credentials, saml
      3. Run: ls packages/cli/templates/framework-wiring/
      4. Assert: output contains sveltekit, nextjs, nuxt, python, ts-lib
    Expected Result: All 9 template directories present
    Evidence: .sisyphus/evidence/task-11-template-dirs.txt
  ```

  **Commit**: YES (Wave 4-5 group commit with Tasks 12-15)
  - Message: `feat(cli): add stub templates, entrypoint, tests, and build config`

 [x] 13. Unit Tests — Substitution Engine

  **What to do**:
  Create `packages/cli/src/index.ts` — the main entry point for the `create-cisco-authkit` binary. This module orchestrates the full user flow from intro to scaffolding complete.

  ```typescript
  // index.ts — CLI entrypoint
  // Note: shebang is injected by tsup banner, not written here
  import * as p from '@clack/prompts';
  import { collectAuthConfig } from './prompts.js';
  import { scaffold, directoryExists } from './scaffolder.js';
  import { join } from 'node:path';
  import { readFileSync } from 'node:fs';
  import { fileURLToPath } from 'node:url';
  import { dirname } from 'node:path';

  // Read version from package.json at runtime
  const pkgPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'package.json');
  const { version } = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version: string };

  async function main() {
    const args = process.argv.slice(2);

    // Handle --version flag
    if (args.includes('--version') || args.includes('-v')) {
      console.log(version);
      process.exit(0);
    }

    // Handle --help flag
    if (args.includes('--help') || args.includes('-h')) {
      console.log(`create-cisco-authkit v${version}`);
      console.log('Usage: create-cisco-authkit [project-name]');
      console.log('       create-cisco-authkit --version');
      process.exit(0);
    }

    p.intro(`create-cisco-authkit v${version}`);

    // Collect auth configuration via interactive prompts
    const config = await collectAuthConfig();

    // Determine output directory
    const destDir = join(process.cwd(), config.projectName);

    // Check for directory conflicts
    if (directoryExists(destDir)) {
      const shouldOverwrite = await p.confirm({
        message: `Directory "${config.projectName}" already exists. Overwrite?`,
        initialValue: false,
      });
      if (!shouldOverwrite || p.isCancel(shouldOverwrite)) {
        p.cancel('Setup cancelled.');
        process.exit(0);
      }
    }

    // Display Phase 2 notice for stub frameworks
    const stubFrameworks: string[] = ['nextjs', 'nuxt', 'python', 'ts-lib'];
    if (stubFrameworks.includes(config.framework)) {
      p.note(
        `${config.framework} templates are Phase 2 stubs.\nThe auth wiring is a placeholder.\nSvelteKit has the full implementation.`,
        'Phase 2 Notice'
      );
    }

    // Scaffold the project
    const spinner = p.spinner();
    spinner.start(`Creating ${config.projectName}...`);

    try {
      await scaffold({
        config,
        destDir,
        overwrite: true,
      });
      spinner.stop(`Created ${config.projectName}`);
    } catch (error) {
      spinner.stop('Failed to create project');
      p.log.error(error instanceof Error ? error.message : String(error));
      process.exit(1);
    }

    // Success message
    p.note(
      [
        `cd ${config.projectName}`,
        'bun install',
        'cp .env.example .env  # Add your credentials',
        'bun dev',
      ].join('\n'),
      'Next Steps'
    );

    p.outro(`Auth is wired. Read AUTH.md for registration steps.`);
  }

  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
  ```

  **Must NOT do**:
  - Do NOT use `console.log` for user-facing messages — use `p.log.info`, `p.note`, `p.outro`
  - Do NOT swallow the error from `scaffold()` — display it and exit with code 1
  - Do NOT write the shebang in source — tsup `banner` handles it

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Integrates all CLI modules, handles user flow, error handling
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES (with Tasks 11, 13)
  - **Parallel Group**: Wave 4
  - **Blocks**: Task 15
  - **Blocked By**: Tasks 5, 8

  **References**:
  - `packages/cli/src/prompts.ts:collectAuthConfig` — the function this calls
  - `packages/cli/src/scaffolder.ts:scaffold`, `directoryExists` — file generation
  - `packages/cli/src/types.ts:Framework` — for the stub framework check
  - `@clack/prompts` README — `p.spinner()`, `p.note()`, `p.outro()` usage

  **Acceptance Criteria**:
  - [ ] `--version` flag prints version and exits 0
  - [ ] `--help` flag prints usage and exits 0
  - [ ] Successful scaffold exits 0 with outro message
  - [ ] Failed scaffold exits 1 with error message
  - [ ] Pre-existing directory triggers overwrite confirmation prompt

  **QA Scenarios**:

  ```
  Scenario: --version flag works before build
    Tool: Bash
    Steps:
      1. Run: bun packages/cli/src/index.ts --version
      2. Assert: output matches semver pattern (e.g., "0.1.0")
      3. Assert: exit code 0
    Expected Result: Version printed cleanly
    Evidence: .sisyphus/evidence/task-12-version-flag.txt

  Scenario: Full decision tree + scaffold E2E
    Tool: interactive_bash (tmux)
    Steps:
      1. tmux: new-session -d -s e2e-test
      2. send-keys: bun packages/cli/src/index.ts Enter
      3. Wait for audience prompt; select Workforce (arrow key + Enter)
      4. Select DUO
      5. Select Web App
      6. Select OpenID Connect
      7. Select SvelteKit
      8. Confirm no credentials (default: No + Enter)
      9. Type project name: "e2e-test-project" + Enter
      10. Assert: output contains "Created e2e-test-project"
      11. Assert: directory e2e-test-project/ created
      12. Assert: e2e-test-project/src/hooks.server.ts exists
    Expected Result: Full CLI flow completes, project scaffolded
    Evidence: .sisyphus/evidence/task-12-e2e-flow.txt
  ```

  **Commit**: YES (Wave 4-5 group commit with Tasks 11, 13-15)
  - Message: `feat(cli): add stub templates, entrypoint, tests, and build config`

- [ ] 13. Unit Tests — Substitution Engine

  **What to do**:
  Create `packages/cli/tests/substitution.test.ts` with comprehensive unit tests for the substitution engine.

  ```typescript
  import { test, expect, describe } from 'bun:test';
  import { substituteVars, buildTemplateVars } from '../src/substitution';
  import type { TemplateVars } from '../src/types';
  import { CISCO_ENDPOINTS } from '../src/types';

  const fullVars: TemplateVars = {
    PROJECT_NAME: 'test-project',
    CISCO_CLIENT_ID: 'test-client-id',
    CISCO_CLIENT_SECRET: 'test-secret',
    CISCO_DISCOVERY_URL: 'https://example.com/.well-known/openid-configuration',
    CISCO_TOKEN_URL: 'https://example.com/v1/token',
    CISCO_AUTH_URL: 'https://example.com/v1/authorize',
    CISCO_CALLBACK_PATH: '/auth/callback',
    CISCO_LOGOUT_PATH: '/auth/logout',
    AUDIENCE_LABEL: 'Workforce',
    PROVIDER_LABEL: 'Workforce DUO',
    FLOW_LABEL: 'auth-code-server',
    FRAMEWORK_LABEL: 'sveltekit',
  };

  describe('substituteVars', () => {
    test('replaces single variable', () => {
      expect(substituteVars('Hello {{PROJECT_NAME}}', fullVars)).toBe('Hello test-project');
    });

    test('replaces multiple variables in one string', () => {
      const result = substituteVars('{{PROJECT_NAME}} uses {{FLOW_LABEL}}', fullVars);
      expect(result).toBe('test-project uses auth-code-server');
    });

    test('handles templates with no variables', () => {
      expect(substituteVars('no variables here', fullVars)).toBe('no variables here');
    });

    test('throws on missing variable', () => {
      expect(() => substituteVars('{{NONEXISTENT_VAR}}', fullVars as any))
        .toThrow('NONEXISTENT_VAR');
    });

    test('throws with list of ALL missing variables', () => {
      expect(() => substituteVars('{{MISSING_A}} and {{MISSING_B}}', fullVars as any))
        .toThrow(/MISSING_A.*MISSING_B|MISSING_B.*MISSING_A/);
    });

    test('does not substitute partial matches (e.g. {PROJECT_NAME})', () => {
      const result = substituteVars('only {PROJECT_NAME} (single braces)', fullVars);
      expect(result).toBe('only {PROJECT_NAME} (single braces)');
    });
  });

  describe('buildTemplateVars', () => {
    test('uses provided credentials when present', () => {
      const vars = buildTemplateVars({
        audience: 'workforce', provider: 'duo', appType: 'web-app',
        integration: 'openid', authFlow: 'auth-code-server', framework: 'sveltekit',
        projectName: 'my-app',
        credentials: { clientId: 'real-id', clientSecret: 'real-secret' },
      });
      expect(vars.CISCO_CLIENT_ID).toBe('real-id');
      expect(vars.CISCO_CLIENT_SECRET).toBe('real-secret');
    });

    test('uses placeholder strings when no credentials', () => {
      const vars = buildTemplateVars({
        audience: 'workforce', provider: 'duo', appType: 'web-app',
        integration: 'openid', authFlow: 'auth-code-server', framework: 'sveltekit',
        projectName: 'my-app',
      });
      expect(vars.CISCO_CLIENT_ID).toBe('your-client-id');
      expect(vars.CISCO_CLIENT_SECRET).toBe('your-client-secret');
    });

    test('uses duo endpoints for duo provider', () => {
      const vars = buildTemplateVars({
        audience: 'workforce', provider: 'duo', appType: 'web-app',
        integration: 'openid', authFlow: 'auth-code-server', framework: 'sveltekit',
        projectName: 'my-app',
      });
      expect(vars.CISCO_TOKEN_URL).toBe(CISCO_ENDPOINTS.duo.tokenUrl);
    });

    test('uses non-workforce endpoints for non-workforce provider', () => {
      const vars = buildTemplateVars({
        audience: 'non-workforce', provider: 'non-workforce', appType: 'web-app',
        integration: 'openid', authFlow: 'auth-code-server', framework: 'sveltekit',
        projectName: 'my-app',
      });
      expect(vars.CISCO_TOKEN_URL).toBe(CISCO_ENDPOINTS['non-workforce'].tokenUrl);
    });
  });
  ```

  **Must NOT do**:
  - Do NOT test `processTemplateFile` with real filesystem in unit tests — that's integration testing (Task 14)
  - Do NOT use `beforeEach` global mocks — keep tests isolated and pure

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Writing bun test unit tests for pure functions with known inputs/outputs
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES (with Tasks 11, 12)
  - **Parallel Group**: Wave 4
  - **Blocks**: Task 14
  - **Blocked By**: Task 6

  **References**:
  - `packages/cli/src/substitution.ts` — functions under test
  - `packages/cli/src/types.ts:TemplateVars`, `CISCO_ENDPOINTS` — test fixtures
  - bun:test docs: https://bun.sh/docs/test/writing

  **Acceptance Criteria**:
  - [ ] All tests pass: `bun test packages/cli/tests/substitution.test.ts`
  - [ ] ≥8 test cases covering: happy path, missing vars, multi-var, no-var, placeholder fallbacks, provider endpoints
  - [ ] Zero `as any` except where testing error conditions with invalid input

  **QA Scenarios**:

  ```
  Scenario: All substitution tests pass
    Tool: Bash
    Steps:
      1. Run: cd packages/cli && bun test tests/substitution.test.ts
      2. Assert exit code 0
      3. Assert output shows "X pass, 0 fail"
      4. Assert X >= 8
    Expected Result: All tests pass, ≥8 tests
    Evidence: .sisyphus/evidence/task-13-sub-tests.txt
  ```

  **Commit**: YES (Wave 4-5 group commit with Tasks 11, 12, 14, 15)
  - Message: `feat(cli): add stub templates, entrypoint, tests, and build config`

 [x] 14. Unit Tests — Scaffolder

  **What to do**:
  Create `packages/cli/tests/scaffolder.test.ts` with unit tests for the scaffolder's template path resolution and other pure logic. Use `mock()` or `spyOn()` from bun:test to avoid real filesystem operations in unit tests.

  ```typescript
  import { test, expect, describe } from 'bun:test';
  import { resolveTemplatePaths, directoryExists } from '../src/scaffolder';
  import type { AuthConfig } from '../src/types';
  import { existsSync, mkdirSync, rmSync } from 'node:fs';
  import { join } from 'node:path';
  import { tmpdir } from 'node:os';

  const baseConfig: AuthConfig = {
    audience: 'workforce',
    provider: 'duo',
    appType: 'web-app',
    integration: 'openid',
    authFlow: 'auth-code-server',
    framework: 'sveltekit',
    projectName: 'test-project',
  };

  describe('resolveTemplatePaths', () => {
    test('returns auth-code-server path for OpenID web-app config', () => {
      const paths = resolveTemplatePaths(baseConfig);
      expect(paths.authFlowDir).toContain('auth-flows/auth-code-server');
    });

    test('returns sveltekit wiring path for sveltekit framework', () => {
      const paths = resolveTemplatePaths(baseConfig);
      expect(paths.frameworkWiringDir).toContain('framework-wiring/sveltekit');
    });

    test('shared dir always points to templates/shared', () => {
      const paths = resolveTemplatePaths(baseConfig);
      expect(paths.sharedDir).toContain('templates/shared');
    });

    test('returns client-credentials path for API config', () => {
      const paths = resolveTemplatePaths({
        ...baseConfig,
        appType: 'api',
        authFlow: 'client-credentials',
        integration: undefined,
      });
      expect(paths.authFlowDir).toContain('auth-flows/client-credentials');
    });

    test('returns nextjs wiring path for nextjs framework', () => {
      const paths = resolveTemplatePaths({ ...baseConfig, framework: 'nextjs' });
      expect(paths.frameworkWiringDir).toContain('framework-wiring/nextjs');
    });
  });

  describe('directoryExists', () => {
    const testDir = join(tmpdir(), 'cisco-authkit-test-' + Date.now());

    test('returns false for non-existent directory', () => {
      expect(directoryExists('/tmp/definitely-does-not-exist-xyz')).toBe(false);
    });

    test('returns false for empty directory', () => {
      mkdirSync(testDir, { recursive: true });
      expect(directoryExists(testDir)).toBe(false);
      rmSync(testDir, { recursive: true });
    });

    test('returns true for directory with contents', () => {
      mkdirSync(join(testDir, 'subdir'), { recursive: true });
      expect(directoryExists(testDir)).toBe(true);
      rmSync(testDir, { recursive: true });
    });
  });
  ```

  **Must NOT do**:
  - Do NOT test `scaffold()` itself in unit tests (too many FS dependencies) — that's the E2E QA scenario in Task 8
  - Do NOT leave test artifacts in `/tmp` on failure — use `rmSync` in cleanup

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Requires understanding of scaffolder internals and careful test isolation
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES (with Task 15)
  - **Parallel Group**: Wave 5
  - **Blocks**: Task 15 (build must pass all tests)
  - **Blocked By**: Tasks 8, 9, 10, 13

  **References**:
  - `packages/cli/src/scaffolder.ts:resolveTemplatePaths`, `directoryExists` — functions under test
  - `packages/cli/src/types.ts:AuthConfig` — test fixture type
  - bun:test: `describe`, `test`, `expect`, `beforeAll`, `afterAll`

  **Acceptance Criteria**:
  - [ ] All tests pass: `bun test packages/cli/tests/scaffolder.test.ts`
  - [ ] ≥7 test cases covering: path resolution for each authFlow, each framework, directoryExists behavior
  - [ ] No real project files created in `/tmp` that aren't cleaned up

  **QA Scenarios**:

  ```
  Scenario: All scaffolder tests pass
    Tool: Bash
    Steps:
      1. Run: cd packages/cli && bun test tests/scaffolder.test.ts
      2. Assert exit code 0
      3. Assert "X pass, 0 fail" where X >= 7
    Expected Result: All tests pass
    Evidence: .sisyphus/evidence/task-14-scaffolder-tests.txt
  ```

  **Commit**: YES (Wave 4-5 group commit)
  - Message: `feat(cli): add stub templates, entrypoint, tests, and build config`

- [ ] 15. tsup Build + E2E CLI Smoke Test

  **What to do**:
  Verify the full build pipeline works and the built binary executes correctly end-to-end. This task is primarily about verification, not new implementation (tsup.config.ts was created in Task 2). Fix any issues found.

  **Steps**:
  1. Run `bun install` from root — verify all workspaces linked
  2. Run `bun run build` from root — this triggers `turbo run build` which builds `packages/cli/`
  3. Verify `packages/cli/dist/index.js` exists
  4. Verify the file starts with `#!/usr/bin/env node` (tsup banner worked)
  5. Verify `chmod +x packages/cli/dist/index.js` (or that it's already executable)
  6. Run the full `bun test` suite from root — all tests must pass
  7. Run the CLI `--version` flag: `node packages/cli/dist/index.js --version`
  8. Run an E2E scaffold via tmux (full decision tree, keyboard navigation)

  **If any issues found**:
  - `tsup.config.ts` adjustments go here (e.g., external packages, resolve issues)
  - TypeScript errors found during build go here
  - Missing file references in scaffolder go here

  **Must NOT do**:
  - Do NOT change the package.json `bin` path — it must point to `./dist/index.js`
  - Do NOT skip the E2E test to "save time" — it is the primary acceptance gate

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Integration verification requiring both build tooling and interactive CLI testing
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: NO — this is the final integration task
  - **Parallel Group**: Wave 5 (sequential after Wave 4)
  - **Blocks**: F1–F4
  - **Blocked By**: Tasks 11, 12, 14

  **References**:
  - `packages/cli/tsup.config.ts` — build configuration (Task 2)
  - `turbo.json` — build pipeline (Task 1)
  - `packages/cli/package.json` — bin field and scripts

  **Acceptance Criteria**:
  - [ ] `bun run build` exits 0 and creates `packages/cli/dist/index.js`
  - [ ] `head -1 packages/cli/dist/index.js` outputs `#!/usr/bin/env node`
  - [ ] `bun test` (all packages) exits 0 with ≥12 test cases passing
  - [ ] `node packages/cli/dist/index.js --version` prints version and exits 0
  - [ ] E2E: Running the built CLI through the full decision tree generates a valid `test-app/` directory

  **QA Scenarios**:

  ```
  Scenario: Build succeeds and shebang is present
    Tool: Bash
    Steps:
      1. Run: bun install && bun run build
      2. Assert exit code 0
      3. Run: head -1 packages/cli/dist/index.js
      4. Assert output is "#!/usr/bin/env node"
      5. Run: node packages/cli/dist/index.js --version
      6. Assert output matches semver (e.g., "0.1.0")
    Expected Result: Build succeeds, shebang present, version flag works
    Evidence: .sisyphus/evidence/task-15-build.txt

  Scenario: Full E2E — built binary scaffolds a SvelteKit project
    Tool: interactive_bash (tmux)
    Steps:
      1. tmux: new-session -d -s e2e-built
      2. send-keys: node packages/cli/dist/index.js Enter
      3. Navigate prompts: Workforce → DUO → Web App → OpenID Connect → SvelteKit → No (creds) → test-sveltekit-app
      4. Wait for "Auth is wired" outro message
      5. Assert: directory test-sveltekit-app/ exists
      6. Assert: test-sveltekit-app/src/hooks.server.ts exists
      7. Assert: test-sveltekit-app/src/routes/auth/login/+server.ts exists
      8. Assert: test-sveltekit-app/src/lib/server/auth.ts exists
      9. Assert: test-sveltekit-app/.env.example exists and contains CISCO_DISCOVERY_URL
      10. Assert: test-sveltekit-app/.env does NOT exist
      11. Run: grep -r 'your-client-secret\|real.*secret' test-sveltekit-app/src/
      12. Assert: zero matches (no credentials in source)
    Expected Result: Complete SvelteKit project generated with correct auth wiring
    Evidence: .sisyphus/evidence/task-15-e2e-scaffold.txt
  ```

  **Commit**: YES — final commit covering all remaining Wave 4-5 tasks
  - Message: `feat(cli): add stub templates, entrypoint, tests, and build config`
  - Pre-commit check: `bun run build && bun test`

---

## Final Verification Wave

- [ ] F1. **Plan Compliance Audit** — `oracle`
  Read the plan end-to-end. For each "Must Have": verify implementation exists (read file, run command, check binary). For each "Must NOT Have": search codebase for forbidden patterns (`grep -r "hardcoded"`, `grep -rn "PKCE"` in auth-code-server, `grep -rn "bun-workspaces"`). Check evidence files in `.sisyphus/evidence/`. Compare deliverables against plan.
  Output: `Must Have [N/N] | Must NOT Have [N/N] | Tasks [N/N] | VERDICT: APPROVE/REJECT`

- [ ] F2. **Code Quality + bun test** — `unspecified-high`
  Run `bun install && bun run build && bun test` from root. Review all `packages/cli/src/` files for: `as any`, `@ts-ignore`, empty catches, `console.log` in non-CLI code, commented-out blocks, unused imports. Check for AI slop: excessive comments, generic names (`data`, `result`, `item`), over-abstraction.
  Output: `Build [PASS/FAIL] | Tests [N pass/N fail] | Files [N clean/N issues] | VERDICT`

- [ ] F3. **Real E2E QA — Run the CLI** — `unspecified-high`
  Use `interactive_bash` (tmux). Run `node packages/cli/dist/index.js` (or `bunx create-cisco-authkit`). Navigate the decision tree: Workforce → DUO → Web App → OpenID → SvelteKit → skip creds → project name `test-app`. Verify ALL expected output files exist with correct content. Verify `.env.example` has correct Cisco endpoints. Verify NO credentials appear in any `.ts` file.
  Output: `Decision tree [PASS/FAIL] | Files generated [N/N] | Secrets check [CLEAN/FAIL] | VERDICT`

- [ ] F4. **Scope Fidelity Check** — `deep`
  For each task: read "What to do", then read actual files created (git status / file tree). Verify 1:1 — everything specified was built, nothing beyond scope was added. Check "Must NOT do" compliance per-task. Flag cross-task contamination (e.g., Task 9 touching framework-wiring files). Flag unaccounted files.
  Output: `Tasks [N/N compliant] | Contamination [CLEAN/N issues] | Unaccounted [CLEAN/N files] | VERDICT`

---

## Commit Strategy

- **Wave 1 (Tasks 1–4)**: `feat(monorepo): initialize cisco-authkit workspace structure`
  Files: `package.json`, `turbo.json`, `tsconfig.base.json`, `.changeset/config.json`, `.gitignore`, `README.md`, `packages/*/package.json`, `packages/*/tsconfig.json`, `packages/*/src/index.ts`

- **Wave 2 (Tasks 5–7)**: `feat(cli): implement core CLI modules and shared templates`
  Files: `packages/cli/src/prompts.ts`, `packages/cli/src/substitution.ts`, `packages/cli/src/types.ts`, `packages/cli/templates/shared/`

- **Wave 3 (Tasks 8–10)**: `feat(cli): add scaffolder and SvelteKit auth templates`
  Files: `packages/cli/src/scaffolder.ts`, `packages/cli/templates/auth-flows/auth-code-server/`, `packages/cli/templates/framework-wiring/sveltekit/`

- **Wave 4–5 (Tasks 11–15)**: `feat(cli): add stub templates, entrypoint, tests, and build config`
  Files: `packages/cli/src/index.ts`, `packages/cli/tests/`, `packages/cli/templates/*/stub/`, `packages/cli/tsup.config.ts`

---

## Success Criteria

### Verification Commands
```bash
bun install          # Expected: workspace packages linked, no errors
bun run build        # Expected: packages/cli/dist/index.js created
bun test             # Expected: all tests pass (≥12 tests in packages/cli/)
node packages/cli/dist/index.js --version  # Expected: prints version
```

### Final Checklist
- [ ] All "Must Have" items implemented
- [ ] All "Must NOT Have" patterns absent from codebase
- [ ] `bun test` passes with ≥12 test cases covering substitution + scaffolder
- [ ] Running CLI produces a valid SvelteKit project structure for Workforce DUO → Web App → OpenID path
- [ ] Generated project has ZERO hardcoded credentials
- [ ] All 6 workspace packages resolve correctly
