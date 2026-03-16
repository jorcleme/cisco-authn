# cisco-authn-monorepo

A monorepo for Cisco authentication toolkit with OpenID Connect support.

## Packages

| Package         | Description                                                                       |
| --------------- | --------------------------------------------------------------------------------- |
| `packages/cli`  | `create-cisco-authn` — interactive scaffold CLI                                   |
| `packages/core` | `cisco-authn-core` — shared OIDC/session runtime (published to Cisco Artifactory) |

## Project Structure

```
cisco-authn-monorepo/
├── packages/
│   ├── cli/              # create-cisco-authn CLI
│   ├── core/             # cisco-authn-core shared runtime
│   └── ...               # Framework-specific packages
├── package.json          # Root workspaces configuration
├── turbo.json            # Turbo build pipeline
├── tsconfig.base.json    # Base TypeScript configuration
└── .changeset/           # Changesets configuration
```

## Package Manager

This monorepo supports two package managers. **Bun is canonical** (primary); pnpm is supported for contributors who prefer it.

|                  | Bun                       | pnpm                          |
| ---------------- | ------------------------- | ----------------------------- |
| Role             | Primary / canonical       | Secondary / contributor       |
| Lockfile         | `bun.lock` (committed)    | `pnpm-lock.yaml` (gitignored) |
| Workspace config | `package.json#workspaces` | `pnpm-workspace.yaml`         |

### Bun (primary)

```bash
bun install
bun run build
bun run test
bun run lint
```

### pnpm (secondary)

```bash
pnpm install   # no lockfile committed — resolves from registry
pnpm run build
pnpm run test
pnpm run lint
```

> **Note**: `bun.lockb` is the source of truth. If you use pnpm, your `pnpm-lock.yaml` stays local and is gitignored.

- **Bun version**: 1.3.8+
- **Node version**: 18.0.0+

## Quick Start

### Install Dependencies

```bash
bun install
```

### Build All Packages

```bash
bun run build
```

### Development Mode

```bash
bun run dev
```

### Run Tests

```bash
bun run test
```

### Lint Code

```bash
bun run lint
```

## Workspaces

This monorepo is organized using Bun workspaces. Each package in `packages/*` is automatically linked and managed.

To add a new workspace package:

1. Create a new directory in `packages/`
2. Add a `package.json` with unique `name` and `version`
3. Run `bun install` from the root

## Build System

We use [Turbo](https://turbo.build) for efficient build orchestration:

- **build**: Compiles packages (depends on dependencies being built first)
- **dev**: Development mode (no caching)
- **test**: Runs tests (caches results, depends on build)
- **lint**: Lints code (caches results)

## More Information

- [Bun Documentation](https://bun.sh)
- [Turbo Documentation](https://turbo.build)

---

## CLI Usage

### Scaffold a new project

```bash
bunx create-cisco-authn install
```

The interactive installer detects your framework, prompts for OIDC credentials, and writes auth files into your project.

### `env` — Manage credential environments

Store and switch between credential sets for dev, staging, and production:

```bash
# Add a named environment
bunx create-cisco-authn env add staging

# List all environments (* = active)
bunx create-cisco-authn env list

# Switch active environment (pre-fills credentials on next install)
bunx create-cisco-authn env switch staging

# Remove an environment
bunx create-cisco-authn env remove staging
```

### JSON / CI mode

Pass `--json` (or pipe stdout) to receive a structured NDJSON event stream — one JSON object per line:

```bash
bunx create-cisco-authn install --json | jq .type
```

Example output:

```
"cli:start"
"detection:start"
"detection:complete"
"prompting:start"
"prompting:complete"
"scaffold:start"
"scaffold:file"
"scaffold:complete"
"validation:start"
"validation:complete"
"done"
```

Human-readable output goes to **stderr**; machine-readable NDJSON goes to **stdout**. Pipe them independently:

```bash
bunx create-cisco-authn install --json 2>/dev/null | jq '{type, ts, level}'
```

---

## Artifactory Setup (prerequisite)

Generated projects depend on `cisco-authn-core` via Cisco Artifactory. The generated project `.npmrc` only maps the `@cisco` scope to the Cisco registry. Authenticate separately with your own Cisco Artifactory account before installing dependencies.

1. Sign in to Cisco Artifactory with your own user account or create your own read-only token from the [Cisco Artifactory portal](https://repo-art.cisco.com)
2. Keep credentials in your user-level npm config (`~/.npmrc`) or use package-manager login — do not put personal tokens in the project `.npmrc`
3. The generated project already includes this safe scoped registry mapping:

```ini
@cisco:registry=https://repo-art.cisco.com/artifactory/api/npm/npm-remote/
```

One safe login option is:

```bash
npm login --registry=https://repo-art.cisco.com/artifactory/api/npm/npm-remote/ --scope=@cisco
```

> Never commit personal Artifactory tokens to the project `.npmrc` or source tree.
