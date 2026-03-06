# Implementation Guide: Patterns to Adopt from WorkOS CLI

## Executive Summary
This document outlines 5 critical patterns from WorkOS CLI that should be incorporated into create-cisco-authkit. These patterns have been battle-tested in production and provide significant UX/DX advantages.

---

## 1. STATE MACHINE ORCHESTRATION (XState)

### Current Gap in Cisco
The installer likely uses a linear flow: `detect → prompt → generate → validate`. This makes error recovery difficult.

### WorkOS Solution
Uses XState v5 with complex state graph:
- **States:** detection → credentials → git-check → branch-creation → agent-execution → validation → completion
- **Substates:** Handles dirty git, protected branches, auth failures with recovery paths
- **Emitters:** Each state transition emits events (e.g., `detection:complete`, `agent:progress`, `validation:complete`)

### Benefits
✅ Non-linear recovery (can jump states on error)  
✅ Pause/resume capability (long-running installs)  
✅ Event-driven architecture (UI adapters subscribe to state changes)  
✅ Testability (mock state transitions)  

### Implementation Checklist
- [ ] Install `xstate` v5
- [ ] Define `InstallerMachineContext` with full state
- [ ] Define `InstallerMachineEvent` types
- [ ] Define actor functions (detection, validation, agent)
- [ ] Create emitter pattern for state transitions
- [ ] Update run.ts to use interpreter
- [ ] Add state visualization (for debugging)

**Effort:** 2-3 days  
**Impact:** Major (enables future resume/retry features)

---

## 2. FRAMEWORK CONFIG INTERFACE (Declarative)

### Current Gap
Likely has `if (framework === 'nextjs')` branching throughout the codebase.

### WorkOS Solution
Each framework is a single config export:
```typescript
// src/integrations/nextjs/index.ts
export const config: FrameworkConfig = {
  metadata: { name: 'Next.js', integration: 'nextjs', ... },
  detection: { packageName: 'next', getVersion: ..., ... },
  environment: { requiresApiKey: true, getEnvVars: ... },
  analytics: { getTags: ... },
  prompts: { getAdditionalContextLines: ... },
  ui: { successMessage: '...', getOutroChanges: ..., ... }
};

export async function run(options: InstallerOptions): Promise<string> {
  return runAgentInstaller(config, options);
}
```

### Benefits
✅ Zero branching (use config[integration].something)  
✅ Easy to add frameworks (copy + modify config)  
✅ Consistent structure across all frameworks  
✅ Self-documenting (read config = understand framework needs)  

### Implementation Checklist
- [ ] Create `lib/framework-config.ts` with interface
- [ ] Refactor each framework into `integrations/{name}/index.ts`
- [ ] Create registry loader (auto-discover frameworks)
- [ ] Remove all `if (framework === ...)` branches
- [ ] Update type system to use config properties

**Effort:** 1-2 days (refactoring, no new logic)  
**Impact:** Major (codebase clarity)

---

## 3. DUAL OUTPUT MODES (Human + JSON)

### Current Gap
CLI likely only supports human-readable output. This blocks CI integration and agent orchestration.

### WorkOS Solution
Single resolver function determines mode:
```typescript
export function resolveOutputMode(jsonFlag?: boolean): OutputMode {
  if (jsonFlag) return 'json';
  if (!process.stdout.isTTY) return 'json'; // Auto-detect non-TTY
  if (process.env.WORKOS_NO_PROMPT) return 'json';
  return 'human';
}

// Use everywhere:
if (isJsonMode()) {
  console.log(JSON.stringify({ status: 'ok', data }));
} else {
  console.log(chalk.green('✅ Success!'));
}
```

### Benefits
✅ Same CLI works for humans + agents  
✅ Auto-detection (no flags needed in CI)  
✅ Structured errors to stderr  
✅ Agent-friendly from day 1  

### Implementation Checklist
- [ ] Create `utils/output.ts` with mode resolver
- [ ] Replace all `console.log()` calls with output helpers
- [ ] Create JSON schema for structured output
- [ ] Add `--json` flag to all commands
- [ ] Test with piped output (e.g., `command | jq`)
- [ ] Document JSON output format

**Effort:** 3-4 days  
**Impact:** High (CI readiness)

---

## 4. SECURITY-FIRST CREDENTIAL HANDLING

### Current Gap
Credentials stored in .env or hardcoded. No masking. No redaction in logs.

### WorkOS Solution
Three layers:
1. **Input Masking:** `clack` prompts with `mask: '*'`
2. **Log Redaction:** Regex-based redaction in logs
3. **Secure Storage:** System keyring + file fallback
4. **Auto-gitignore:** `.env.local` auto-added to `.gitignore`

```typescript
// Input masking
const apiKey = await clack.password('API Key (masked):', { mask: '*' });

// Log redaction
function redactCredentials(obj: any): string {
  return JSON.stringify(obj).replace(/sk_test_[a-zA-Z0-9]+/g, 'sk_test_...XXX');
}

// Storage
writeEnvLocal(dir, { API_KEY: key }); // Auto-adds to .gitignore

// Keyring
const entry = new Entry('cisco-authkit', 'credentials');
entry.setPassword(JSON.stringify(creds)); // System keyring (or file fallback)
```

### Benefits
✅ Users never see credentials in output  
✅ Logs safe to share  
✅ Credentials never in git  
✅ System keyring when available  

### Implementation Checklist
- [ ] Use `@clack/prompts` with input masking
- [ ] Create `utils/redact.ts` with redaction logic
- [ ] Create `lib/credential-store.ts` with keyring + fallback
- [ ] Update `lib/env-writer.ts` to auto-.gitignore
- [ ] Audit all console output for credentials
- [ ] Add redaction to debug logs

**Effort:** 2-3 days  
**Impact:** Critical (security, trust)

---

## 5. NDJSON STREAMING FOR HEADLESS MODE

### Current Gap
Headless installer likely blocks or returns final result. No streaming progress.

### WorkOS Solution
Non-TTY mode streams NDJSON (newline-delimited JSON):
```typescript
// CLI emits one JSON object per line
{"type":"detection:complete","integration":"nextjs","timestamp":"2026-03-06T..."}
{"type":"agent:start","timestamp":"..."}
{"type":"agent:progress","message":"Analyzing project structure...","timestamp":"..."}
{"type":"agent:progress","message":"Creating routes...","timestamp":"..."}
{"type":"validation:start","framework":"nextjs","timestamp":"..."}
{"type":"validation:complete","passed":true,"issues":[],"timestamp":"..."}
{"type":"complete","success":true,"files_modified":["middleware.ts","..."],"timestamp":"..."}
```

### Benefits
✅ Real-time progress for orchestrators  
✅ Agents can react to progress events  
✅ No polling needed  
✅ Structured, parseable output  

### Implementation Checklist
- [ ] Create event emitter system
- [ ] Define event types (detection, agent, validation, completion)
- [ ] Emit NDJSON in non-TTY mode
- [ ] Add timestamps to all events
- [ ] Test with `jq` parsing
- [ ] Document event schema

**Effort:** 2-3 days  
**Impact:** High (orchestration-ready)

---

## IMPLEMENTATION TIMELINE

| Phase | Pattern | Duration | Dependencies |
|-------|---------|----------|--------------|
| 1 | Framework Config (pattern #2) | 1-2d | None |
| 2 | XState Machine (pattern #1) | 2-3d | Phase 1 |
| 3 | Output Modes (pattern #3) | 3-4d | Phase 1 |
| 4 | Security (pattern #4) | 2-3d | None |
| 5 | NDJSON Streaming (pattern #5) | 2-3d | Phase 3 |
| **Total** | | **10-15 days** | Can parallelize |

---

## SUCCESS CRITERIA

- [ ] Framework config eliminates all `if (framework === ...)` checks
- [ ] `npx create-cisco-authkit install | jq` works without errors
- [ ] Credentials never appear in stdout/logs (audit with grep)
- [ ] `WORKOS_NO_PROMPT=1 create-cisco-authkit install --api-key ... | jq '.events[]'` works
- [ ] State machine can pause/resume (optional for v1)
- [ ] All 6 frameworks use same config interface

---

## RISK MITIGATION

### Risk: Over-engineering
**Mitigation:** Start with framework config (#2) and security (#4). Add state machine (#1) only if install flow becomes complex.

### Risk: Breaking existing behavior
**Mitigation:** Implement dual-output mode (#3) behind feature flag first. Rollout gradually.

### Risk: NDJSON parsing errors
**Mitigation:** Test with `jq`, `python -m json.tool`, Node.js JSON.parse(). Add validation.

---

## NEXT STEPS

1. **Week 1:** Review this document with team
2. **Week 2:** Spike on FrameworkConfig + XState (proof of concept)
3. **Week 3-4:** Implement patterns in order
4. **Week 5:** Integration testing + documentation

---

## RESOURCES

- WorkOS CLI repo: https://github.com/workos/cli
- Full analysis: See WORKOS_ANALYSIS.md in this directory
- XState docs: https://stately.ai/docs/xstate
- Clack prompts: https://github.com/natemoo-re/clack

---

## PHASE 3 EXECUTION UPDATE (CURRENT STATUS)

- XState machine wiring is active in `packages/cli/src/commands/install.ts`.
- Install flow transitions are actor-driven with injected services (`detectFramework`, `runScaffold`, `runValidation`).
- NDJSON streaming includes a versioned envelope (`schemaVersion: 1`) and payload redaction for secret-like keys.
- Scaffolder `.npmrc` behavior is merge-safe and idempotent for Cisco Artifactory scoped lines.
- Findings and validation evidence are documented in `PHASE3_FINDINGS.md`.
