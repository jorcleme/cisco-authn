# Gap Remediation: cisco-authn Monorepo Post-Phase Cleanup

## TL;DR

> **Quick Summary**: Remediate 6 design gaps discovered during post-Phase 1/2/3 audit — incomplete naming migration (`authkit` → `authn`), stale AUTH.md wiring, orphaned stub packages, potential integration test gaps, stale boulder state, and documentation drift.
> 
> **Deliverables**:
> - All `~/.cisco/authkit/` filesystem paths renamed to `~/.cisco/authn/`
> - AUTH.md updated: `.env` → `.env.local`, Step 2 rewritten for pre-populated credentials
> - 4 stub packages (`nextjs`, `nuxt`, `sveltekit`, `python`) removed from monorepo
> - Integration test coverage verified; subprocess-spawn tests added if gaps found
> - Boulder state cleared to completed/clean
> - IMPLEMENTATION_GUIDE.md checklist updated; core package description fixed
> 
> **Estimated Effort**: Medium (6 tasks, ~2-3 hours execution)
> **Parallel Execution**: YES — 3 waves
> **Critical Path**: Task 1 (boulder) → Task 3 (rename) → Task 4 (AUTH.md) → Task 6 (docs)

---

## Context

### Original Request
Evaluate the cisco-authn CLI monorepo's Phase 1/2/3 plans against actual implementation, identify design gaps, and remediate all discovered issues.

### Interview Summary
**Key Discussions**:
- **Naming migration**: User confirmed clean rename (no migration shim for `~/.cisco/authkit/` users)
- **Stub packages**: User confirmed complete removal; framework templates will be implemented separately later
- **AUTH.md wiring**: `.env` → `.env.local` across all references; Step 2 rewrite for pre-populated credentials
- **Integration tests**: 268 tests already pass; need to verify coverage completeness before adding more

**Research Findings**:
- Phase 2 audit: 8/8 deliverables COMPLETE (268 tests, exceeding all targets)
- Phase 3 audit: 11.5/12 items COMPLETE (4 known gaps from PHASE3_FINDINGS.md)
- Architecture quality: 9/10 (FrameworkConfig and XState patterns solid)
- Security posture: 9/10 (cookie flags, redaction, .gitignore all excellent)
- Type safety: 10/10 (zero `as any`, proper `unknown` usage)

### Metis Review
**Identified Gaps** (addressed):
- "ENV var names must NOT be renamed — only filesystem paths" → Guardrail added to Task 3
- "README already updated by user" → Verified: zero `authkit` references remain in README.md
- ".env.example handling needs explicit decision" → Defaulted to KEEP (documentation purpose)
- "Run `bun test` before AND after stub removal to verify no regressions" → Added to Task 2 QA
- "Historical plan files (.sisyphus/plans/*.md) must NOT be touched" → Explicit exclusion in Task 3
- "Check for tmp dir prefixes in tests using 'authkit'" → Included in Task 3 scope

---

## Work Objectives

### Core Objective
Close all 6 design gaps identified during the post-implementation audit to bring the monorepo to a clean, consistent state.

### Concrete Deliverables
- `packages/cli/src/lib/env-store.ts`: Lines 7, 8, 158 updated (`authkit` → `authn`)
- `packages/cli/tests/env-commands.test.ts`: Line 53 comment updated
- `packages/cli/tests/non-interactive-install.test.ts`: Line 69 tmpdir prefix updated
- `packages/core/package.json`: Description field updated
- `packages/cli/templates/shared/AUTH.md`: Lines 20, 23, 26, 33 updated (`.env` → `.env.local`)
- `packages/nextjs/`, `packages/nuxt/`, `packages/sveltekit/`, `packages/python/`: Deleted
- `.sisyphus/boulder.json`: Cleared to completed state
- `IMPLEMENTATION_GUIDE.md`: Checklist items checked off where implemented

### Definition of Done
- [ ] `bun test` passes with 0 failures from project root
- [ ] `bun run build` succeeds with 0 errors
- [ ] `grep -ri "authkit" packages/ --exclude-dir=node_modules` returns 0 results (case-insensitive)
- [ ] `ls packages/` shows only `cli/` and `core/`
- [ ] AUTH.md contains no `.env` references (only `.env.local`)

### Must Have
- All `~/.cisco/authkit/` filesystem paths migrated to `~/.cisco/authn/`
- AUTH.md Step 2 rewritten for pre-populated credential flow
- All 4 stub packages removed
- All existing tests continue passing after changes
- Boulder state cleared

### Must NOT Have (Guardrails)
- **NO renaming of environment variable names** (CISCO_CLIENT_ID, etc. stay as-is)
- **NO references to `authkit` should remain anywhere** — user confirmed full rename to `authn` naming convention (README already updated)
- **NO touching `.sisyphus/plans/cisco-authkit-phase*.md`** — these are historical records
- **NO migration shim** for users with existing `~/.cisco/authkit/` directories
- **NO editing root `package.json` workspaces field** — glob `packages/*` auto-handles stub removal
- **NO removing `.env.example`** template files — they serve documentation purposes
- **NO adding duplicate test coverage** — verify gaps exist before writing tests
- **NO over-abstracting** or introducing unnecessary indirection during rename

---

## Verification Strategy

> **ZERO HUMAN INTERVENTION** — ALL verification is agent-executed. No exceptions.
> Acceptance criteria requiring "user manually tests/confirms" are FORBIDDEN.

### Test Decision
- **Infrastructure exists**: YES (bun test, 268 tests, 15 test files)
- **Automated tests**: Tests-after (verify existing tests pass after changes; add only if gaps found)
- **Framework**: bun test
- **Commands**: `bun test` from project root; `bun test packages/cli/tests` for CLI-specific

### QA Policy
Every task MUST include agent-executed QA scenarios.
Evidence saved to `.sisyphus/evidence/task-{N}-{scenario-slug}.{ext}`.

- **Filesystem changes**: Use Bash (grep, ls, cat) — Verify file contents, directory existence
- **Build verification**: Use Bash (bun run build) — Verify zero errors
- **Test verification**: Use Bash (bun test) — Verify all pass, count matches
- **Config changes**: Use Bash (cat, jq) — Verify JSON structure

---

## Execution Strategy

### Parallel Execution Waves

```
Wave 1 (Start Immediately — independent foundation tasks):
├── Task 1: Clear stale boulder state [quick]
├── Task 2: Remove stub packages + verify builds [quick]
└── Task 5: Verify integration test coverage [quick]

Wave 2 (After Wave 1 — core rename + auth fixes):
├── Task 3: Rename authkit → authn filesystem paths (depends: 2) [quick]
└── Task 4: Fix AUTH.md wiring (depends: none, but logically grouped) [quick]

Wave 3 (After Wave 2 — documentation cleanup):
└── Task 6: Documentation debt cleanup (depends: 3, 4) [quick]

Wave FINAL (After ALL tasks — independent review):
├── Task F1: Plan compliance audit [oracle]
├── Task F2: Code quality review [unspecified-high]
├── Task F3: Real QA verification [unspecified-high]
└── Task F4: Scope fidelity check [deep]

Critical Path: Task 2 → Task 3 → Task 6
Parallel Speedup: ~50% faster than sequential
Max Concurrent: 3 (Wave 1)
```

### Dependency Matrix

| Task | Depends On | Blocks | Wave |
|------|-----------|--------|------|
| 1 | — | — | 1 |
| 2 | — | 3 | 1 |
| 3 | 2 | 6 | 2 |
| 4 | — | 6 | 2 |
| 5 | — | — | 1 |
| 6 | 3, 4 | F1-F4 | 3 |

### Agent Dispatch Summary

- **Wave 1**: 3 tasks — T1 → `quick`, T2 → `quick`, T5 → `quick`
- **Wave 2**: 2 tasks — T3 → `quick`, T4 → `quick`
- **Wave 3**: 1 task — T6 → `quick`
- **FINAL**: 4 tasks — F1 → `oracle`, F2 → `unspecified-high`, F3 → `unspecified-high`, F4 → `deep`

---

## TODOs

- [ ] 1. Clear Stale Boulder State

  **What to do**:
  - Read `.sisyphus/boulder.json` — currently points to completed Phase 1 plan
  - Replace contents with a cleared/completed state JSON:
    ```json
    {
      "active_plan": null,
      "completed_at": "<current ISO timestamp>",
      "note": "Phase 1-3 complete. Gap remediation plan supersedes."
    }
    ```
  - Verify the file is valid JSON after write

  **Must NOT do**:
  - Do NOT delete `.sisyphus/` directory or any subdirectory
  - Do NOT modify any files in `.sisyphus/plans/` — they are historical records
  - Do NOT touch `.sisyphus/evidence/` or `.sisyphus/notepads/`

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Single file edit, trivial JSON replacement
  - **Skills**: `[]`
    - No specialized skills needed for JSON file editing

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Tasks 2, 5)
  - **Blocks**: None
  - **Blocked By**: None (can start immediately)

  **References**:

  **Pattern References**:
  - `.sisyphus/boulder.json` (lines 1-9) — Current stale state pointing to `cisco-authkit-phase1.md`

  **WHY Each Reference Matters**:
  - The boulder.json file is the orchestrator's tracking state. A stale pointer could confuse future `/start-work` invocations.

  **Acceptance Criteria**:

  **QA Scenarios (MANDATORY):**

  ```
  Scenario: Boulder state is cleared and valid JSON
    Tool: Bash
    Preconditions: .sisyphus/boulder.json exists with stale Phase 1 pointer
    Steps:
      1. Run: cat .sisyphus/boulder.json | bun -e "const j = JSON.parse(await Bun.stdin.text()); console.log(j.active_plan === null ? 'CLEARED' : 'STALE')"
      2. Assert output is "CLEARED"
      3. Run: cat .sisyphus/boulder.json | bun -e "JSON.parse(await Bun.stdin.text()); console.log('VALID_JSON')"
      4. Assert output is "VALID_JSON"
    Expected Result: Boulder state shows null active_plan and valid JSON structure
    Failure Indicators: active_plan is not null, JSON parse error, file missing
    Evidence: .sisyphus/evidence/task-1-boulder-cleared.txt
  ```

  **Commit**: YES
  - Message: `chore: clear stale boulder state`
  - Files: `.sisyphus/boulder.json`
  - Pre-commit: —

- [ ] 2. Remove Stub Packages

  **What to do**:
  - Run `bun test` FIRST and capture baseline test count (expected: 268+)
  - Run `bun run build` FIRST and confirm success
  - Delete these 4 directories entirely:
    - `packages/nextjs/` (contains: .turbo/, dist/, node_modules/, package.json, src/, tsconfig.json)
    - `packages/nuxt/` (same structure)
    - `packages/sveltekit/` (same structure)
    - `packages/python/` (contains: cisco_authkit/, pyproject.toml, README.md)
  - Run `bun install` to regenerate `bun.lock` without the removed packages
  - Run `bun run build` again — must succeed
  - Run `bun test` again — count must be >= baseline
  - Verify `ls packages/` shows only `cli/` and `core/`

  **Must NOT do**:
  - Do NOT edit root `package.json` workspaces field — the glob `packages/*` handles removal automatically
  - Do NOT edit `pnpm-workspace.yaml` — same glob pattern (`packages/*`)
  - Do NOT edit `turbo.json` — already verified to have generic pipeline with no per-package refs
  - Do NOT remove any files outside the 4 stub package directories

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Directory deletion + build/test verification; no code logic involved
  - **Skills**: `[]`
    - No specialized skills needed for rm -rf and build verification

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Tasks 1, 5)
  - **Blocks**: Task 3 (rename depends on clean workspace)
  - **Blocked By**: None (can start immediately)

  **References**:

  **Pattern References**:
  - `packages/nextjs/package.json` — Stub package manifest (verify it's truly a stub before deletion)
  - `packages/nuxt/package.json` — Same
  - `packages/sveltekit/package.json` — Same
  - `packages/python/pyproject.toml` — Python stub manifest
  - `turbo.json` — Already verified: generic pipeline, no per-package references. Safe to delete stubs.
  - `pnpm-workspace.yaml` — Glob-based (`packages/*`), auto-excludes deleted packages
  - Root `package.json` — `workspaces` field uses glob, auto-handles

  **WHY Each Reference Matters**:
  - Stub package.json files should be checked to confirm no real implementation exists before deletion
  - turbo.json/pnpm-workspace.yaml/root package.json confirm no manual per-package wiring that would break

  **Acceptance Criteria**:

  **QA Scenarios (MANDATORY):**

  ```
  Scenario: Stub packages are fully removed
    Tool: Bash
    Preconditions: packages/nextjs/, packages/nuxt/, packages/sveltekit/, packages/python/ exist
    Steps:
      1. Run: ls packages/
      2. Assert output contains ONLY "cli" and "core" (2 entries)
      3. Run: test -d packages/nextjs && echo "EXISTS" || echo "GONE"
      4. Assert output is "GONE" for each of nextjs, nuxt, sveltekit, python
    Expected Result: Only cli/ and core/ remain in packages/
    Failure Indicators: Any stub directory still exists, unexpected directories appear
    Evidence: .sisyphus/evidence/task-2-stubs-removed.txt

  Scenario: Build and tests pass after stub removal
    Tool: Bash
    Preconditions: Stub packages deleted, bun install completed
    Steps:
      1. Run: bun install
      2. Assert exit code 0
      3. Run: bun run build
      4. Assert exit code 0, no error output
      5. Run: bun test 2>&1 | tail -5
      6. Assert output shows 0 failures, test count >= 268
    Expected Result: Build succeeds, all tests pass, no regressions
    Failure Indicators: Build errors, test failures, missing dependencies
    Evidence: .sisyphus/evidence/task-2-build-after-removal.txt

  Scenario: No broken workspace references
    Tool: Bash
    Preconditions: Stubs removed, bun install completed
    Steps:
      1. Run: bun pm ls 2>&1
      2. Assert no "missing" or "not found" errors referencing nextjs/nuxt/sveltekit/python
      3. Run: cat turbo.json | grep -c "nextjs\|nuxt\|sveltekit\|python"
      4. Assert output is "0"
    Expected Result: No dangling references to removed packages
    Failure Indicators: Package resolution errors, turbo pipeline failures
    Evidence: .sisyphus/evidence/task-2-no-dangling-refs.txt
  ```

  **Commit**: YES
  - Message: `chore: remove stub packages (nextjs, nuxt, sveltekit, python)`
  - Files: `packages/nextjs/`, `packages/nuxt/`, `packages/sveltekit/`, `packages/python/`, `bun.lock`
  - Pre-commit: `bun run build && bun test`

- [ ] 3. Rename `authkit` → `authn` in Filesystem Paths

  **What to do**:
  - Edit `packages/cli/src/lib/env-store.ts`:
    - Line 7: `'.cisco', 'authkit', 'envs'` → `'.cisco', 'authn', 'envs'`
    - Line 8: `'.cisco', 'authkit', 'active-env'` → `'.cisco', 'authn', 'active-env'`
    - Line 158: `'.cisco', 'authkit'` → `'.cisco', 'authn'`
  - Edit `packages/cli/tests/env-commands.test.ts`:
    - Line 53: Update comment from `~/.cisco/authkit/envs/` to `~/.cisco/authn/envs/`
  - Edit `packages/cli/tests/non-interactive-install.test.ts`:
    - Line 69: Update tmpdir prefix from `'authkit-non-interactive-'` to `'authn-non-interactive-'`
  - Run `grep -r "\.cisco/authkit" packages/ --include="*.ts"` — must return 0 results
  - Run `bun test packages/cli/tests` — all tests must pass

  **Must NOT do**:
  - **Do NOT rename any environment variable names** (CISCO_CLIENT_ID, CISCO_CLIENT_SECRET, etc.)
  - **Do NOT rename `cisco-authn-core` package name** in `packages/core/package.json` — it is already correct
  - **Do NOT touch `.sisyphus/plans/cisco-authkit-phase*.md`** — historical records
  - **Do NOT touch README.md** — user already updated it; no `authkit` references remain
  - **Do NOT add a migration shim** or backwards compatibility layer
  - **Do NOT rename any directories** — only string constants inside files

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 5 targeted string replacements across 3 files; no logic changes
  - **Skills**: `[]`
    - No specialized skills needed for find-and-replace operations

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with Task 4)
  - **Blocks**: Task 6 (docs cleanup depends on rename being complete)
  - **Blocked By**: Task 2 (clean workspace after stub removal)

  **References**:

  **Pattern References**:
  - `packages/cli/src/lib/env-store.ts:7-8` — STORE_DIR and ACTIVE_ENV_FILE constants using `'authkit'` path segment
  - `packages/cli/src/lib/env-store.ts:158` — mkdir call in `setActive()` with hardcoded `'authkit'` path
  - `packages/cli/tests/env-commands.test.ts:53` — Comment referencing `~/.cisco/authkit/envs/`
  - `packages/cli/tests/non-interactive-install.test.ts:69` — mkdtempSync prefix `'authkit-non-interactive-'`

  **API/Type References**:
  - `packages/cli/src/lib/env-store.ts:10-32` — EnvStore schema/types are unchanged; only path constants change

  **WHY Each Reference Matters**:
  - Lines 7-8 are the root path constants that ALL env store operations use. Changing these propagates the rename to all filesystem operations (add, list, switch, remove, getActive, setActive).
  - Line 158 is a separate hardcoded mkdir path in setActive() that MUST match the constants on lines 7-8, or envs would be created in one dir but the active pointer in another.
  - The test files reference old paths in comments and tmpdir prefixes — these must match for consistency and grep-clean verification.

  **Acceptance Criteria**:

  **QA Scenarios (MANDATORY):**

  ```
  Scenario: All authkit filesystem path references are renamed
    Tool: Bash
    Preconditions: Task 2 complete (clean workspace), env-store.ts has authkit paths
    Steps:
      1. Run: grep -rn "\.cisco/authkit" packages/ --include="*.ts" --include="*.json"
      2. Assert output is empty (0 matches)
      3. Run: grep -n "\.cisco/authn" packages/cli/src/lib/env-store.ts
      4. Assert 3 matches on lines 7, 8, 158
    Expected Result: Zero authkit path references in packages/; 3 authn references in env-store.ts
    Failure Indicators: Any grep hit for .cisco/authkit, missing .cisco/authn on expected lines
    Evidence: .sisyphus/evidence/task-3-rename-grep.txt

  Scenario: Env store operations work after rename
    Tool: Bash
    Preconditions: env-store.ts paths updated to authn
    Steps:
      1. Run: bun test packages/cli/tests/env-commands.test.ts
      2. Assert all tests pass (0 failures)
      3. Run: bun test packages/cli/tests/credential-store.test.ts
      4. Assert all tests pass (0 failures)
    Expected Result: All env-related tests pass with new paths
    Failure Indicators: Test failures mentioning path not found, ENOENT, or authkit directory
    Evidence: .sisyphus/evidence/task-3-env-tests-pass.txt

  Scenario: Full test suite still passes
    Tool: Bash
    Preconditions: All renames complete
    Steps:
      1. Run: bun test 2>&1 | tail -10
      2. Assert 0 failures, test count >= 268
    Expected Result: No regressions from rename
    Failure Indicators: Any test failure, reduced test count
    Evidence: .sisyphus/evidence/task-3-full-suite.txt
  ```

  **Commit**: YES
  - Message: `fix: rename authkit → authn in filesystem paths`
  - Files: `packages/cli/src/lib/env-store.ts`, `packages/cli/tests/env-commands.test.ts`, `packages/cli/tests/non-interactive-install.test.ts`
  - Pre-commit: `bun test packages/cli/tests`

- [ ] 4. Fix AUTH.md Wiring (`.env` → `.env.local` + Pre-populated Credentials)

  **What to do**:
  - Edit `packages/cli/templates/shared/AUTH.md`:
    - Line 20: Change `Copy \`.env.example\` to \`.env\`` → `Copy \`.env.example\` to \`.env.local\``
    - Line 23: Change `cp .env.example .env` → `cp .env.example .env.local`
    - Line 26: Change `Then edit \`.env\`:` → `Then edit \`.env.local\`:`
    - Line 33: Change `Never commit \`.env\` to version control` → `Never commit \`.env.local\` to version control`
  - Rewrite Step 2 intro to acknowledge that `writeEnvLocal` in the scaffolder pre-populates credentials:
    - Add note: "Your credentials were pre-populated during scaffolding. Verify they are correct in `.env.local`:"
    - Keep the env var reference block but frame it as "verify" not "fill in"
  - Keep `.env.example` references intact — they serve a documentation purpose
  - Verify all Mustache template variables (`{{...}}`) are preserved exactly

  **Must NOT do**:
  - Do NOT remove `.env.example` references — they document the expected env var shape
  - Do NOT modify Mustache template variable names (`{{CISCO_CALLBACK_PATH}}`, etc.)
  - Do NOT change environment variable names (CISCO_CLIENT_ID, etc.)
  - Do NOT restructure the document — keep same heading hierarchy

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Targeted text replacements in a single markdown template file
  - **Skills**: `[]`
    - No specialized skills needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with Task 3)
  - **Blocks**: Task 6 (docs cleanup)
  - **Blocked By**: None (logically grouped with Wave 2 but no hard dependency)

  **References**:

  **Pattern References**:
  - `packages/cli/templates/shared/AUTH.md:20` — "Copy `.env.example` to `.env`" needs → `.env.local`
  - `packages/cli/templates/shared/AUTH.md:23` — `cp .env.example .env` command needs → `.env.local`
  - `packages/cli/templates/shared/AUTH.md:26` — "Then edit `.env`:" needs → `.env.local`
  - `packages/cli/templates/shared/AUTH.md:33` — "Never commit `.env`" needs → `.env.local`

  **API/Type References**:
  - `packages/cli/src/scaffolder.ts` — Contains `writeEnvLocal()` function that pre-populates `.env.local` during scaffold. AUTH.md Step 2 should reflect this behavior.

  **WHY Each Reference Matters**:
  - The scaffolder writes `.env.local` (not `.env`), so AUTH.md must match to avoid confusing users
  - Credentials are pre-populated by `writeEnvLocal()`, so Step 2 should say "verify" not "fill in"
  - `.env.example` serves as documentation of expected vars — must be preserved even if `.env.local` is the runtime file

  **Acceptance Criteria**:

  **QA Scenarios (MANDATORY):**

  ```
  Scenario: AUTH.md uses .env.local consistently
    Tool: Bash
    Preconditions: AUTH.md has old .env references
    Steps:
      1. Run: grep -n "\.env\b" packages/cli/templates/shared/AUTH.md | grep -v "\.env\.local\|\.env\.example\|\.env.example"
      2. Assert output is empty (0 bare .env references)
      3. Run: grep -c "\.env\.local" packages/cli/templates/shared/AUTH.md
      4. Assert count >= 4 (lines 20, 23, 26, 33 equivalent)
    Expected Result: Zero bare .env references; at least 4 .env.local references
    Failure Indicators: Any bare .env reference found, fewer than 4 .env.local references
    Evidence: .sisyphus/evidence/task-4-auth-md-env-refs.txt

  Scenario: Mustache template variables are preserved
    Tool: Bash
    Preconditions: AUTH.md has been edited
    Steps:
      1. Run: grep -c "{{" packages/cli/templates/shared/AUTH.md
      2. Assert count >= 8 (original template variable count)
      3. Run: grep "{{PROJECT_NAME}}\|{{AUDIENCE_LABEL}}\|{{PROVIDER_LABEL}}\|{{FLOW_LABEL}}\|{{FRAMEWORK_LABEL}}\|{{CISCO_CALLBACK_PATH}}\|{{CISCO_DISCOVERY_URL}}\|{{CISCO_LOGOUT_PATH}}" packages/cli/templates/shared/AUTH.md | wc -l
      4. Assert count >= 8
    Expected Result: All template variables preserved
    Failure Indicators: Missing template variable, count mismatch
    Evidence: .sisyphus/evidence/task-4-template-vars-preserved.txt

  Scenario: Step 2 reflects pre-populated credential flow
    Tool: Bash
    Preconditions: AUTH.md Step 2 rewritten
    Steps:
      1. Run: grep -A5 "Step 2" packages/cli/templates/shared/AUTH.md | head -8
      2. Assert contains "pre-populated" or "verify" language
      3. Assert does NOT contain "fill in your credentials" as primary instruction
    Expected Result: Step 2 acknowledges credentials were pre-populated during scaffolding
    Failure Indicators: Still says "fill in your credentials" without verification context
    Evidence: .sisyphus/evidence/task-4-step2-rewrite.txt
  ```

  **Commit**: YES
  - Message: `docs: fix AUTH.md wiring (.env → .env.local, pre-populated credentials)`
  - Files: `packages/cli/templates/shared/AUTH.md`
  - Pre-commit: —

- [ ] 5. Verify Integration Test Coverage and Fill Gaps

  **What to do**:
  - Run `bun test packages/cli/tests --reporter=verbose 2>&1` and capture full test enumeration
  - Categorize existing tests by coverage area:
    - **Unit tests**: detect, scaffolder, output, redact, substitution, ndjson-emitter, framework-config, credential-store
    - **Integration tests**: ndjson-ordering, non-interactive-install, install-credential-prefill-integration, env-commands, stream-separation, install-machine, install-credential-prefill
  - Check if these specific integration scenarios have coverage:
    - Subprocess-spawn of `create-cisco-authn install --json` with mock stdin
    - End-to-end NDJSON event ordering in real subprocess
    - `env add` / `env list` / `env switch` / `env remove` in real subprocess
  - **IF gaps are found**: Write minimal subprocess-spawn integration tests to fill them
  - **IF no gaps**: Document the coverage map and mark as complete (no new tests needed)
  - Run `bun test` to verify count is >= 268 and 0 failures

  **Must NOT do**:
  - Do NOT add duplicate test coverage for scenarios already tested
  - Do NOT refactor existing tests — only add new ones if gaps exist
  - Do NOT exceed scope: subprocess-spawn tests only, no E2E with real OIDC providers
  - Do NOT add test infrastructure or frameworks — use existing bun test

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Primary task is verification (reading test output); writing tests only if gaps found
  - **Skills**: `[]`
    - No specialized skills needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Tasks 1, 2)
  - **Blocks**: None (independent verification task)
  - **Blocked By**: None (can start immediately)

  **References**:

  **Pattern References**:
  - `packages/cli/tests/non-interactive-install.test.ts` — Existing subprocess-spawn pattern using `Bun.spawn` with stdin/stdout piping
  - `packages/cli/tests/ndjson-ordering.test.ts` — NDJSON event ordering test pattern
  - `packages/cli/tests/install-credential-prefill-integration.test.ts` — Integration test showing credential prefill via env store
  - `packages/cli/tests/env-commands.test.ts` — Real env store operations (add, list, switch, remove)
  - `packages/cli/tests/stream-separation.test.ts` — stdout/stderr stream separation verification
  - `packages/cli/tests/install-machine.test.ts` — XState machine test pattern

  **Test References**:
  - All 15 test files in `packages/cli/tests/` — Review each to build coverage map

  **WHY Each Reference Matters**:
  - The non-interactive-install and ndjson-ordering tests already cover subprocess-spawn patterns. Need to verify they're sufficient before adding duplicates.
  - The env-commands tests already test real filesystem operations. Need to confirm they cover all 4 subcommands.
  - Metis flagged "check integration coverage" but prior audit found most tests already exist — this task is primarily verification.

  **Acceptance Criteria**:

  **QA Scenarios (MANDATORY):**

  ```
  Scenario: Test coverage map is documented
    Tool: Bash
    Preconditions: bun test is runnable
    Steps:
      1. Run: bun test packages/cli/tests 2>&1 | grep -E "^\s*(✓|✗|pass|fail)" | wc -l
      2. Assert count >= 268
      3. Run: bun test packages/cli/tests 2>&1 | grep -c "fail"
      4. Assert count is 0
    Expected Result: 268+ tests pass, 0 failures, coverage map documented
    Failure Indicators: Test count below 268, any failures
    Evidence: .sisyphus/evidence/task-5-coverage-map.txt

  Scenario: No duplicate test coverage added
    Tool: Bash
    Preconditions: Task 5 complete (either new tests added or marked as no-gaps)
    Steps:
      1. Run: bun test packages/cli/tests 2>&1 | tail -5
      2. If new tests were added: verify test count increased by exactly N (number of new tests)
      3. If no tests added: verify test count is same as baseline
    Expected Result: Test count is either unchanged (no gaps) or increased by a precise, justified amount
    Failure Indicators: Unexplained test count change, duplicate describe blocks
    Evidence: .sisyphus/evidence/task-5-test-count-delta.txt
  ```

  **Commit**: YES (only if new tests written)
  - Message: `test: add integration test coverage for identified gaps`
  - Files: `packages/cli/tests/*.test.ts`
  - Pre-commit: `bun test`

- [ ] 6. Documentation Debt Cleanup

  **What to do**:
  - Edit `packages/core/package.json`:
    - Line 4: Change `"description": "Shared OIDC session runtime for Cisco AuthKit integrations"` → `"description": "Shared OIDC session runtime for cisco-authn integrations"`
    - Note: The `name` field (`cisco-authn-core`) is already correct — do NOT change it
  - Verify `README.md` has NO `authkit` references remaining (user already updated it)
  - Edit `IMPLEMENTATION_GUIDE.md`:
    - Check off checklist items that were implemented in Phases 1-3:
      - `[x] Install xstate v5` (implemented)
      - `[x] Define InstallerMachineContext with full state` (implemented)
      - `[x] Define InstallerMachineEvent types` (implemented)
      - `[x] Define actor functions (detection, validation, agent)` (implemented)
      - `[x] Create emitter pattern for state transitions` (implemented)
      - `[x] Update run.ts to use interpreter` (implemented)
    - Only check items that have verified implementation in the codebase
  - Verify README.md `@cisco/authkit-core` references are NOT changed (Artifactory package name)

  **Must NOT do**:
  - Do NOT rename `cisco-authn-core` package name in `packages/core/package.json` — already correct
  - Do NOT check off IMPLEMENTATION_GUIDE.md items without verifying they're actually implemented
  - Do NOT restructure or rewrite documentation — only targeted updates
  - Do NOT re-edit README.md — user already updated it; verify only

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Targeted edits to 2 files; description string change + checkbox toggling
  - **Skills**: `[]`
    - No specialized skills needed

  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 3 (solo)
  - **Blocks**: Final Verification Wave (F1-F4)
  - **Blocked By**: Task 3 (rename must be complete), Task 4 (AUTH.md must be fixed)

  **References**:

  **Pattern References**:
  - `packages/core/package.json:4` — Description field: `"Shared OIDC session runtime for Cisco AuthKit integrations"` → needs `authn`
  - `IMPLEMENTATION_GUIDE.md:26-32` — XState implementation checklist (unchecked items)

  **API/Type References**:
  - `packages/cli/src/machine/install-machine.ts` — Verify XState machine exists before checking off IMPLEMENTATION_GUIDE items
  - `packages/cli/src/lib/framework-config.ts` — Verify FrameworkConfig pattern exists

  **External References**:
  - `README.md` — Already updated by user; verify no `authkit` references remain

  **WHY Each Reference Matters**:
  - The core package.json description has `AuthKit` (capital K) which the case-insensitive sweep must catch
  - IMPLEMENTATION_GUIDE.md has 7 unchecked items from the XState pattern; most were implemented in Phase 1-2 and should be checked off for accurate documentation
  - README.md was already cleaned by user — verify-only, no edits needed

  **Acceptance Criteria**:

  **QA Scenarios (MANDATORY):**

  ```
  Scenario: Core package description updated
    Tool: Bash
    Preconditions: packages/core/package.json has old description
    Steps:
      1. Run: cat packages/core/package.json | bun -e "const j = JSON.parse(await Bun.stdin.text()); console.log(j.description)"
      2. Assert output contains "authn" (not "AuthKit")
      3. Assert output contains "Shared OIDC session runtime"
      4. Run: cat packages/core/package.json | bun -e "const j = JSON.parse(await Bun.stdin.text()); console.log(j.name)"
      5. Assert output is "cisco-authn-core" (unchanged)
    Expected Result: Description updated to authn; name unchanged
    Failure Indicators: Description still says AuthKit, name field changed
    Evidence: .sisyphus/evidence/task-6-core-pkg-description.txt

  Scenario: IMPLEMENTATION_GUIDE checklist reflects reality
    Tool: Bash
    Preconditions: IMPLEMENTATION_GUIDE.md has unchecked items
    Steps:
      1. Run: grep -c "\[x\]" IMPLEMENTATION_GUIDE.md
      2. Assert checked count increased (was 0, should be >= 6)
      3. Run: grep -c "\[ \]" IMPLEMENTATION_GUIDE.md
      4. Note remaining unchecked items — these should be genuinely unimplemented features
    Expected Result: Implemented features are checked; only future work remains unchecked
    Failure Indicators: Items checked that aren't implemented, implemented features left unchecked
    Evidence: .sisyphus/evidence/task-6-impl-guide-checklist.txt

  Scenario: README has zero authkit references (user already updated)
    Tool: Bash
    Preconditions: Documentation cleanup complete
    Steps:
      1. Run: grep -ic "authkit" README.md
      2. Assert count is 0 (user already renamed all references)
      3. Run: grep "cisco-authn-core" README.md
      4. Assert references exist (new naming convention)
    Expected Result: Zero authkit references in README; cisco-authn-core used consistently
    Failure Indicators: Any authkit reference found in README, missing cisco-authn-core
    Evidence: .sisyphus/evidence/task-6-readme-clean.txt
  ```

  **Commit**: YES
  - Message: `docs: update implementation guide checklist and core package description`
  - Files: `IMPLEMENTATION_GUIDE.md`, `packages/core/package.json`
  - Pre-commit: —

---

## Final Verification Wave (MANDATORY — after ALL implementation tasks)

> 4 review agents run in PARALLEL. ALL must APPROVE. Rejection → fix → re-run.

- [ ] F1. **Plan Compliance Audit** — `oracle`
  Read the plan end-to-end. For each "Must Have": verify implementation exists (read file, grep codebase, run command). For each "Must NOT Have": search codebase for forbidden patterns — reject with file:line if found. Check evidence files exist in `.sisyphus/evidence/`. Compare deliverables against plan.
  Output: `Must Have [N/N] | Must NOT Have [N/N] | Tasks [N/N] | VERDICT: APPROVE/REJECT`

- [ ] F2. **Code Quality Review** — `unspecified-high`
  Run `bun run build` + `bun test`. Review all changed files for: empty catches, console.log in prod, commented-out code, unused imports. Check AI slop: excessive comments, over-abstraction, generic names.
  Output: `Build [PASS/FAIL] | Tests [N pass/N fail] | Files [N clean/N issues] | VERDICT`

- [ ] F3. **Real QA Verification** — `unspecified-high`
  Start from clean state. Execute EVERY QA scenario from EVERY task — follow exact steps, capture evidence. Test cross-task integration (rename + AUTH.md consistency). Test edge cases: `env add` with new path, `env list` after rename. Save to `.sisyphus/evidence/final-qa/`.
  Output: `Scenarios [N/N pass] | Integration [N/N] | Edge Cases [N tested] | VERDICT`

- [ ] F4. **Scope Fidelity Check** — `deep`
  For each task: read "What to do", read actual diff (`git diff`). Verify 1:1 — everything in spec was built (no missing), nothing beyond spec was built (no creep). Check "Must NOT do" compliance. Detect cross-task contamination. Flag unaccounted changes.
  Output: `Tasks [N/N compliant] | Contamination [CLEAN/N issues] | Unaccounted [CLEAN/N files] | VERDICT`

---

## Commit Strategy

| Commit | Message | Files | Pre-commit Check |
|--------|---------|-------|------------------|
| 1 | `chore: clear stale boulder state` | `.sisyphus/boulder.json` | — |
| 2 | `chore: remove stub packages (nextjs, nuxt, sveltekit, python)` | `packages/nextjs/`, `packages/nuxt/`, `packages/sveltekit/`, `packages/python/`, `bun.lock` | `bun run build && bun test` |
| 3 | `fix: rename authkit → authn in filesystem paths` | `packages/cli/src/lib/env-store.ts`, `packages/cli/tests/env-commands.test.ts`, `packages/cli/tests/non-interactive-install.test.ts` | `bun test packages/cli/tests` |
| 4 | `docs: fix AUTH.md wiring (.env → .env.local, pre-populated credentials)` | `packages/cli/templates/shared/AUTH.md` | — |
| 5 | `test: add integration test coverage for identified gaps` (if needed) | `packages/cli/tests/*.test.ts` | `bun test` |
| 6 | `docs: update implementation guide checklist and core package description` | `IMPLEMENTATION_GUIDE.md`, `packages/core/package.json` | — |

---

## Success Criteria

### Verification Commands
```bash
bun test                                          # Expected: 268+ tests, 0 failures
bun run build                                     # Expected: 0 errors
grep -ri "authkit" packages/ --include="*.ts" --include="*.json"  # Expected: 0 results (case-insensitive)
grep -ri "authkit" README.md                      # Expected: 0 results (user already updated)
ls packages/                                      # Expected: cli/ core/ (only 2)
grep "\.env\b" packages/cli/templates/shared/AUTH.md  # Expected: 0 results (only .env.local and .env.example)
cat .sisyphus/boulder.json                        # Expected: completed/cleared state
```

### Final Checklist
- [ ] All "Must Have" present
- [ ] All "Must NOT Have" absent
- [ ] All 268+ tests pass
- [ ] Build succeeds
- [ ] No `authkit` references anywhere in the codebase (case-insensitive, excluding .sisyphus/plans/ historical records)
