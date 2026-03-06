# Phase 3 Findings and Implementation Notes

## Scope Implemented in This Iteration

- Task 7 baseline: yargs routing and env command group (`add`, `switch`, `list`, `remove`).
- Task 8 integration: install command now runs through the XState machine actor with invoked services.
- NDJSON event infrastructure: typed events, schema versioning (`schemaVersion: 1`), and payload redaction for secret-like keys.
- Core package (`@cisco/authkit-core`) runtime utilities and tests.
- Scaffolder hardening for Cisco Artifactory `.npmrc` generation and idempotent merge semantics.

## Architecture Decisions

### 1) Install Orchestration via XState Actor

- `runInstallCommand` now creates a runtime-provided machine actor from `installMachine`.
- Real side effects are injected via `installMachine.provide({ actors: ... })`:
  - `detectFramework`
  - `runScaffold`
  - `runValidation`
- Prompt collection is coordinated by actor state (`prompting`) and sends `PROMPT_DONE` back into the machine.

### 2) Event Contract Stability

- NDJSON events use a typed schema (`packages/cli/src/streaming/event-types.ts`).
- Contract now includes `schemaVersion: 1` for forward compatibility.
- Event payloads are recursively redacted for keys matching secret markers.

### 3) Credential Precedence

- Active environment credentials are merged into prompt output only for missing fields.
- User-entered values from the prompt are preserved.

### 4) Safe `.npmrc` Handling

- Scaffolder writes Cisco Artifactory scoped entries when `.npmrc` is missing.
- If `.npmrc` exists, only missing Cisco lines are appended.
- Existing unrelated `.npmrc` content remains untouched.

## Security Findings and Mitigations

- **Risk**: secrets leaking into logs/streams.
  - **Mitigation**: centralized redaction in NDJSON emitter.
- **Risk**: partial/corrupt global env writes.
  - **Mitigation**: atomic temp-file + rename writes in env store.
- **Risk**: accidental `.npmrc` commit.
  - **Mitigation**: `.npmrc` auto-added to `.gitignore` by scaffolder.

## Verification Evidence

Latest validation run passed:

- `bunx tsc --noEmit -p packages/cli/tsconfig.json`
- `bunx tsc --noEmit -p packages/core/tsconfig.json`
- `bun test packages/cli/tests` → 159 pass
- `bun test packages/core/tests/session-manager.test.ts` → 18 pass
- `bun packages/cli/tests/e2e-smoke.ts` → 6/6 frameworks pass
- `bun run build` in `packages/core` → success

## Remaining Gaps for Full Phase 3 Completion

- Promote machine-level retries to user-confirmed retry loops (`RETRY` flow) for full recoverability UX.
- Add interruption/resume persistence if required for long-running future tasks.
- Expand contract tests to snapshot event ordering and stderr/stdout separation.
- Add integration tests for `env` command routing and install prefill behavior.
