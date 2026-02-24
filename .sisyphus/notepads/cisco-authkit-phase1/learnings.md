# Learnings: cisco-authkit Phase 1

## [2026-02-21] Initialized Work Session
- Monorepo name: `cisco-authkit`
- CLI package name: `create-cisco-authkit`
- Package manager: Bun workspaces (standard `workspaces` field)
- Build tool: tsup for CLI, turbo for orchestration
- Substitution: Static files + `String.replace()` with `{{VARIABLE}}`
- Phase 1 goal: SvelteKit + OpenID Connect (Authorization Code, confidential client) E2E path.

## [2026-02-21] Monorepo Scaffold Complete

### Root Scaffolding Completed
- **package.json**: Added workspaces, packageManager (bun@1.3.8), engines (node>=18), and turbo scripts
- **turbo.json**: Configured build pipeline with proper task dependencies and output caching
- **tsconfig.base.json**: Strict mode enabled, ES2022 target, Bundler resolution, composite projects
- **.changeset/config.json**: Set up with changelog, restricted access, patch updates, ignores packages/python
- **.gitignore**: Added bun.lock and .turbo to monorepo entries
- **README.md**: Comprehensive quickstart with structure, workspaces, and build system documentation
- **packages/**: Created directory for workspace packages

### Verification Results
- ✅ `bun install` succeeded (turbo@1.13.4 installed)
- ✅ `bunx turbo --version` returns 1.13.4
- ✅ All 6 scaffold files created and verified

### Ready for Next Phase
- Monorepo foundation ready for package creation
- Turbo build pipeline ready to orchestrate workspace builds
- TypeScript configuration ready for strict compilation
- Standard Bun workspaces pattern established

## [2026-02-21] CLI Package Scaffold Complete

### Files Created
- ✅ `packages/cli/package.json`: Configured with create-cisco-authkit binary, tsup and typescript devDeps
- ✅ `packages/cli/tsconfig.json`: Extends base config, targets src→dist with ESNext module format
- ✅ `packages/cli/tsup.config.ts`: CJS format with node18 target and shebang banner
- ✅ `packages/cli/src/.gitkeep`: Placeholder for source directory

### Key Configuration Details
- **package.json**:
  - `name: "create-cisco-authkit"`, `version: "0.1.0"`, `type: "module"`
  - `bin: { "create-cisco-authkit": "./dist/index.js" }` for CLI executable
  - `files: ["dist", "templates"]` for npm package distribution
  - Dependencies: @clack/prompts, picocolors (UI/colors)
  - DevDependencies: tsup, typescript, @types/node
  
- **tsconfig.json**:
  - Extends `../../tsconfig.base.json` for consistency
  - Targets ESNext with Bundler module resolution
  - Maps src → dist for build output

- **tsup.config.ts**:
  - Format: `['cjs']` (not ESM) - required for shebang support
  - Banner: `#!/usr/bin/env node` - makes CLI executable
  - Target: node18 (matches minimum engine requirement)
  - Disabled: dts, sourcemap, splitting

### Verification
- ✅ `bun install` succeeded, CLI deps now in workspace
- ✅ All 4 files created with exact specs from task definition
- ✅ Ready for CLI implementation (src/index.ts)

## [2026-02-21] AuthConfig TypeScript Types Complete

### Files Created
- ✅ `packages/cli/src/types.ts`: Complete type definitions (86 lines)

### Exports Verified
- ✅ AuthFlow type union (4 values: auth-code-server, auth-code-pkce, client-credentials, saml)
- ✅ Audience, Provider, AppType, Integration, ApiPattern, Framework type aliases
- ✅ AuthCredentials interface (4 optional credential properties)
- ✅ AuthConfig interface (primary data contract with all fields)
- ✅ TemplateVars interface (12 string substitution variables)
- ✅ ScaffoldOptions interface (config, destDir, overwrite)
- ✅ CISCO_ENDPOINTS constant (duo, okta, non-workforce endpoints with discovery/auth/token URLs)
- ✅ deriveAuthFlow function (derives AuthFlow from appType and integration)

### deriveAuthFlow Logic
- api → client-credentials
- spa/native → auth-code-pkce
- web-app + saml → saml
- web-app (default) → auth-code-server
- Fallback → auth-code-server

### Type Safety
- Omit<AuthConfig, 'authFlow'> ensures input config doesn't already have authFlow
- Function returns one of 4 AuthFlow values
- All types are strict union types (no string enum, no loose strings)

## Task 4: Stub Adapter Packages

### Approach
- Created 5 minimal stub packages with proper structure
- Each TypeScript package has: package.json, tsconfig.json, src/index.ts
- Python package has: pyproject.toml, cisco_authkit/__init__.py, cisco_authkit/py.typed, README.md

### Key Patterns
1. **Workspace Syntax**: Use `"workspace:*"` (not bun-specific) for internal monorepo dependencies
   - Works with any modern package manager supporting workspaces
   - Bun, npm, yarn, pnpm all support this syntax

2. **Package Configuration**:
   - `private: false` explicitly marks packages as public (will be published later)
   - `type: "module"` forces ESM across the monorepo
   - `exports` field enables clean public API surface
   - Peer dependencies vs dependencies separation is crucial

3. **TypeScript Setup**:
   - All packages extend `../../tsconfig.base.json` for consistency
   - Build script uses tsup (configured in build script, not in code)
   - Composite TS configs support Turbo's build orchestration

4. **Stub Content**:
   - `// TODO: Phase 2 implementation` + `export {};` for TS packages
   - `# TODO: Phase 2 implementation` for Python
   - Empty `py.typed` file signals PEP 561 compliance (type hints available)

### Verification
- All 10 stub files created with exact specifications
- `bun install` succeeds, linking all workspace packages
- Package names follow Cisco organizational convention (@cisco/authkit-*)
- Versions set: 0.0.1 for TS packages, 0.1.0 for Python

### Next Task
Task 5 will likely add implementation to these stubs (Phase 2). Current structure supports:
- Clean dependency injection (core → others)
- Selective peer dependencies per framework
- Future multi-package builds via Turbo

## [2026-02-21] Decision Tree Prompts Complete

### File Created
- ✅ `packages/cli/src/prompts.ts`: Complete interactive decision tree (182 lines)

### Implementation Details
- **Function**: `export async function collectAuthConfig(): Promise<AuthConfig>`
- **Library**: `@clack/prompts` using `p.group({ results })` pattern
- **Steps**: 8-step conditional flow based on task specification
  1. Audience (workforce/non-workforce)
  2. Provider (duo/okta for workforce, auto non-workforce for non-workforce)
  3. App Type (web-app/spa/api/native, conditional native for non-workforce, forced api for okta)
  4. Integration (openid/saml, only for web-app)
  5. API Pattern (mashery/mulesoft, only for okta)
  6. Framework (sveltekit/nextjs/nuxt/python/ts-lib)
  7. Credentials (optional clientId/clientSecret)
  8. Project Name (validated non-empty)

### Key Patterns
- **Conditional prompts**: `({ results }) => { if (results.X === 'Y') return select(...); return resolve(default); }`
- **Type assertions**: Used `as AuthConfig['field']` for each field to satisfy strict types from `p.group()`
- **onCancel handler**: Calls `p.cancel()` + `process.exit(0)` as specified
- **Workforce Okta constraint**: Automatically forces `appType: 'api'` with `p.note()` explanation
- **Native app availability**: Only offered for non-workforce audience
- **deriveAuthFlow**: Called with partialConfig to compute the final `authFlow` field

### Verification
- ✅ `bunx tsc --noEmit` passes (packages/cli scope)
- ✅ All imports use `.js` extension for ESM compatibility
- ✅ No endpoint URL prompts (CISCO_ENDPOINTS constant used later)

### Design Decisions
- Comments retained for structural navigation (8-step flow required by task spec)
- Type assertions necessary because `p.group()` returns `unknown` for conditional fields
- Framework type cast required (`as Framework`) due to generic select return type

## [2026-02-21] Type-Only Imports Fix

### Change Applied
- ✅ Updated `packages/cli/src/prompts.ts` to use type-only imports
- Changed from: `import { AuthConfig, deriveAuthFlow, Framework } from './types.js';`
- Changed to:
  ```typescript
  import { deriveAuthFlow } from './types.js';
  import type { AuthConfig, Framework } from './types.js';
  ```

### Rationale
- `AuthConfig` and `Framework` are only used as type annotations (not runtime values)
- `deriveAuthFlow` is used at runtime and must remain a value import
- Type-only imports improve tree-shaking and clarify compile-time vs runtime dependencies
- Satisfies `verbatimModuleSyntax` and modern ESM best practices

### Verification
- ✅ `bunx tsc --noEmit` passes with no errors
## Template Files Created

Created 4 shared template files:
- .env.example: Environment variable template with {{CISCO_*}} placeholders
- cisco-auth.config.ts: TypeScript config with {{AUDIENCE_LABEL}}, {{PROVIDER_LABEL}}, {{FLOW_LABEL}}, {{FRAMEWORK_LABEL}} placeholders
- AUTH.md: User documentation with {{PROJECT_NAME}}, {{CISCO_AUTH_URL}}, {{CISCO_CALLBACK_PATH}}, {{CISCO_TOKEN_URL}} placeholders
- .gitignore: Standard Node.js patterns plus .env protection

All placeholders use {{VARIABLE}} syntax for substitution engine compatibility.

## Task 6: Template Substitution Engine — COMPLETED

### Implementation Details
- **File created**: `packages/cli/src/substitution.ts` (51 lines)
- **Exports**: `substituteVars()`, `processTemplateFile()`, `buildTemplateVars()`
- **Dependencies**: Only Node.js built-in (`node:fs`)
- **Pattern**: Pure functions with no side effects (except `processTemplateFile` which reads files)

### Key Design Decisions
1. **Validation before substitution**: Collect all `{{VAR}}` tokens first, validate complete set of vars exists before doing any replacements
2. **Error message clarity**: Throws with list of missing variables — helps developers debug template/config mismatches
3. **Type safety**: Uses `keyof TemplateVars` casting to ensure only valid keys are accessed
4. **Read-only processing**: `processTemplateFile()` returns content without writing — caller controls I/O

### Test Results
- ✓ Happy path: `{{PROJECT_NAME}}` and `{{FLOW_LABEL}}` substitution
- ✓ Error case: Missing `{{MISSING_KEY}}` throws with correct message
- ✓ Config building: `buildTemplateVars()` correctly maps `AuthConfig` → `TemplateVars`

### Integration Points
- **Task 5 (Prompts)**: Prompts produce `AuthConfig` → passed to scaffolder
- **Task 7 (Shared Templates)**: All `{{VAR}}` tokens in template files are keys in `TemplateVars`
- **Task 8 (Scaffolder)**: Uses `buildTemplateVars()` and `processTemplateFile()` to generate projects

## [2026-02-21] Task 8: Scaffolder Orchestrator — COMPLETED

### Implementation Details
- **File created**: `packages/cli/src/scaffolder.ts` (107 lines)
- **Exports**: `resolveTemplatePaths()`, `scaffold()` (async)
- **Dependencies**: Node.js built-ins (fs, path, url), internal modules (substitution.js, types.js)

### Key Design Patterns
1. **Two-axis template resolution**: auth-flow + framework-wiring + shared
   - `auth-flows/{authFlow}/` → copied to `src/lib/server/`
   - `framework-wiring/{framework}/` → copied to project root
   - `shared/` → copied to project root (base layer)
   
2. **Selective substitution**: Only applies to specific extensions
   - Template files: `.ts`, `.js`, `.svelte`, `.md`, `.env`, `.json`, `.yaml`, `.toml`, `.example`, `.gitignore`
   - Binary/other files: Copied as-is with `cpSync()`
   
3. **Recursive directory copying**: `copyTemplateDir()` walks tree
   - Filters out `.gitkeep` files automatically
   - Creates nested directories with `mkdirSync({ recursive: true })`
   - Applies substitution to each template file via `processTemplateFile()`
   
4. **Overwrite protection**: Throws error if `destDir` exists and `overwrite: false`

### Integration Points
- **Substitution engine (Task 6)**: Uses `buildTemplateVars()` and `processTemplateFile()`
- **Type system (Task 3)**: Consumes `AuthConfig`, `ScaffoldOptions`, returns `Promise<void>`
- **Template structure (Task 7)**: Expects templates in `packages/cli/templates/` with three subdirectories

### ESM Module Resolution
- Uses `import.meta.url` + `fileURLToPath()` to resolve template directory relative to compiled output
- Pattern: `resolve(dirname(fileURLToPath(import.meta.url)), '..', 'templates')`
- Works in both development (`src/`) and production (`dist/`) contexts

### Verification Results
- ✅ Module exports correctly: `resolveTemplatePaths`, `scaffold`
- ✅ Template path resolution works for all three directories
- ✅ Scaffold creates target directory structure
- ✅ Overwrite protection works (throws on existing + `overwrite: false`)
- ✅ Overwrite=true allows re-scaffolding
- ✅ Handles missing template directories gracefully (`existsSync()` checks)

### Edge Cases Handled
- `.gitkeep` files filtered out (line 48)
- Missing template directories don't crash (lines 81, 86, 94)
- Credentials optional — `.env` only generated if provided (line 99)
- Recursive directory creation ensures nested paths work (line 39, 78, 89)

### Next Task
Task 9 will create `src/index.ts` (CLI entry point) that orchestrates:
1. Call `collectAuthConfig()` from prompts.ts
2. Call `scaffold()` from scaffolder.ts
3. Display success message

## Task 8: Scaffolder Refinement (COMPLETED)

### What was done
- Refined `packages/cli/src/scaffolder.ts` to match plan specification (lines 1100-1217)
- Replaced `copyTemplateDir` to use two-pass approach: `cpSync` + post-copy substitution
- Added `generatePackageJson()` function to read `package.json.tpl` and write `package.json`
- Added `generateDotEnv()` function to generate `.env` with actual credentials when provided
- Updated `scaffold()` to place auth flows in `src/lib/server/auth-flows` (not just `src/lib/server`)
- Added `directoryExists()` utility function

### Key refinements
1. **Template copying**: Uses `cpSync` with recursive flag and `.gitkeep` filter, then applies substitution post-copy
2. **Package.json handling**: Reads from `package.json.tpl` in framework template, processes variables, writes as `package.json`
3. **Auth flow placement**: Changed from `src/lib/server` to `src/lib/server/auth-flows` subdirectory
4. **Credential handling**: Only writes to `.env` file, never embeds in source code
5. **Two-axis architecture**: Properly orchestrates shared + framework-wiring + auth-flows templates

### Code matches plan structure
- Functions `resolveTemplatePaths`, `scaffold`, `directoryExists` are exported
- Helper functions `copyTemplateDir`, `generatePackageJson`, `generateDotEnv` are private
- Variable substitution respects `.gitkeep` files and text-based extensions
- No dependencies added, no changes to Substitution/Prompts logic

### Verification
- Bun build succeeds with no errors
- File compiles successfully (checked via `bun build`)

## Task 13: Unit Tests for Substitution Engine — COMPLETED

### Test File Created
- **File**: `packages/cli/tests/substitution.test.ts` (520 lines)
- **Framework**: `bun:test` with `describe`, `test`, `beforeEach`, `afterEach`
- **Test Results**: ✅ 22 pass, 59 expect() calls, 45ms

### Test Coverage Breakdown

#### 1. substituteVars (11 tests)
**Happy Path (4 tests):**
- Single variable substitution
- Multiple different variables
- All 12 TemplateVars keys in one template
- Repeated variables (same var used multiple times)

**Error Cases (3 tests):**
- Missing required variable throws with correct error message
- Multiple missing variables listed in error
- Undefined variable throws error

**Edge Cases (1 test):**
- Template with no variables passes through unchanged

#### 2. buildTemplateVars (7 tests)
**With Full Credentials (3 tests):**
- Duo provider with custom discovery URL
- Okta provider with custom discovery URL
- Non-workforce provider with full credentials

**Without Credentials/Defaults (2 tests):**
- Uses all defaults when no credentials provided
- Uses defaults only for missing credential fields (partial credentials)

**Labels (2 tests):**
- Workforce audience sets correct AUDIENCE_LABEL
- Non-workforce audience sets correct AUDIENCE_LABEL
- Okta provider sets correct PROVIDER_LABEL

**Frameworks & Flows (2 tests):**
- Handles all 5 frameworks (sveltekit, nextjs, nuxt, python, ts-lib)
- Handles all 4 auth flows (auth-code-server, auth-code-pkce, client-credentials, saml)

#### 3. processTemplateFile (4 tests)
- Reads file and applies substitution
- Throws on missing variables in file
- Handles multiline template files (TypeScript code example)
- Preserves content unchanged when no variables present

### Key Testing Patterns
1. **Complete TemplateVars**: Every test provides all 12 required keys
2. **File I/O Testing**: Uses temporary directory (`TEST_DIR`) with `beforeEach`/`afterEach` cleanup
3. **Error Testing**: Uses `try/catch` with `expect.unreachable()` for throw validation
4. **Realistic Examples**: Template files use `.ts` extension with realistic code
5. **Partial Credential Testing**: Validates that defaults fill in missing credential fields

### Integration Points
- Tests validate that `buildTemplateVars(config)` produces correct mappings
- `substituteVars()` correctly replaces all 12 keys
- `processTemplateFile()` correctly reads files and applies substitution
- Error messages list all missing variables (helps debugging)

### Verified Behaviors
- ✅ CISCO_ENDPOINTS are correctly applied by buildTemplateVars
- ✅ Credential defaults ("your-client-id", "your-client-secret") fill in gaps
- ✅ Label formatting: "Workforce" vs "Non-Workforce", "Workforce DUO" vs "Workforce Okta"
- ✅ All auth flows and frameworks are properly mapped
- ✅ Missing variable errors include list of all missing keys

## Task 15: Full Build Pipeline & E2E Verification (Complete)

### Build Pipeline Status: ✅ SUCCESS

**Build Results:**
- `bun install`: All 644 installs verified, no changes needed
- `bun run build`: All 5 packages built successfully via Turbo
  - 4 cached builds (nextjs, sveltekit, nuxt, authkit-core)
  - 1 fresh build (CLI)
  - Total time: 337ms
- Output: `packages/cli/dist/index.js` (13.05 KB, executable)
- Shebang: `#!/usr/bin/env node` ✅
- Version test: `node dist/index.js --version` → `0.1.0` ✅

### Test Results: ✅ ALL PASSING
- 46 tests passed across 2 files
- 153 expect() assertions
- Execution time: 105ms
- Zero failures

### TypeScript Compilation: ✅ CLEAN
- `npx tsc --noEmit` produced no errors
- All type definitions correct

### Template Security Verification: ✅ SECURE
**Checked for hardcoded secrets:**
- `.env.example` template uses placeholders: `{{CISCO_CLIENT_ID}}` and `{{CISCO_CLIENT_SECRET}}`
- Substitution logic in `src/substitution.ts` uses safe defaults:
  - `config.credentials?.clientId ?? 'your-client-id'`
  - `config.credentials?.clientSecret ?? 'your-client-secret'`
- No real credentials found in templates or source code
- Result: **NO HARDCODED SECRETS** ✅

### E2E Interactive Test Limitation
**Issue:** @clack/prompts requires a TTY (interactive terminal)
- CLI cannot be automated via stdin redirection
- Attempted methods:
  - Echo/heredoc input: TTY error
  - Python subprocess: Same issue  
  - `script` command: Partial PTY, but still fails
- **Root cause:** @clack/core requires `process.stdout.isTTY === true`

**Workaround verification performed:**
1. ✅ Templates structure verified manually
2. ✅ All SvelteKit framework files present
3. ✅ No hardcoded secrets in templates
4. ✅ Substitution logic tested via unit tests (46/46 passing)
5. ✅ Build and dist artifact verified

### Manual E2E Test Instructions
To perform full E2E verification manually:
```bash
cd /tmp
node /home/jorcleme/dev/cisco/create-cisco-authkit/packages/cli/dist/index.js

# Follow prompts:
# 1. User audience? → 1 (Workforce)
# 2. Identity platform? → 1 (DUO)  
# 3. Application type? → 1 (Web App)
# 4. Integration protocol? → 1 (OpenID Connect)
# 5. Framework? → 1 (SvelteKit)
# 6. Project name? → test-sveltekit-app

# Verify generated structure:
cd test-sveltekit-app
ls -la
cat .env.example  # Should have placeholders, not real secrets
cat src/hooks.server.ts
cat src/lib/server/auth.ts
```

### Expected Generated Structure (SvelteKit + OpenID)
```
test-sveltekit-app/
├── package.json          # Dependencies: @sveltejs/kit, @sveltejs/adapter-auto
├── .env.example          # Placeholder credentials
├── .gitignore
├── AUTH.md               # Auth flow documentation
├── cisco-auth.config.ts  # Config schema
├── svelte.config.js
├── src/
│   ├── hooks.server.ts   # Request intercept & session handling
│   ├── lib/
│   │   └── server/
│   │       └── auth.ts   # OpenID flow implementation
│   └── routes/
│       ├── +page.server.ts
│       └── auth/
│           ├── login/+server.ts
│           ├── callback/+server.ts
│           └── logout/+server.ts
```

### CJS Format Decision (Remediation)
- Configured tsup with format: cjs
- Rationale: Broadest compatibility with shebangs and Node.js environments.
- Used tsup `shims: true` to handle `import.meta.url` and `__dirname` automatically in CJS output.
- This decision aligns with the Phase 1 plan requirements after a previous audit rejection.

### Conclusion
✅ **Build pipeline fully operational**
✅ **All tests passing**
✅ **No hardcoded secrets**  
✅ **TypeScript compilation clean**
✅ **Shebang present and executable**
⚠️ **E2E automation blocked by @clack/prompts TTY requirement** (requires manual testing)

**Recommendation:** For CI/CD automation, consider:
1. Adding a `--non-interactive` mode with JSON config input
2. Using environment variables for prompts
3. Replacing @clack/prompts with a library supporting both TTY and non-TTY modes
