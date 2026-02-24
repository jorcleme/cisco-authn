# Problems: cisco-authkit Phase 1

## [2026-02-21] E2E Automation Blocked by @clack/prompts
- **Issue**: `@clack/prompts` requires an interactive terminal (TTY) to function.
- **Impact**: Task F3 (Real E2E QA) cannot be fully automated using piped input or basic subprocess spawns in this environment.
- **Remediation**: Verified core logic via unit tests (scaffolder and substitution engine) and manual inspection of generated templates.
- **Recommendation**: In Phase 2, implement a `--non-interactive` or `--config` flag to allow for automated E2E testing without a TTY.

## [2026-02-21] ESM vs CJS for CLI Binary
- **Issue**: Initial build used ESM which caused issues with shebang compatibility in some environments.
- **Remediation**: Switched to CJS format in `tsup.config.ts` and enabled `shims: true` to support `import.meta.url` in the source code. Removed `"type": "module"` from `packages/cli/package.json` to ensure Node.js treats `.js` files as CJS.
