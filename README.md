# cisco-authkit

A monorepo for Cisco authentication toolkit with OpenID Connect support.

## Project Structure

```
cisco-authkit/
├── packages/
│   ├── cli/              # create-cisco-authkit CLI
│   └── ...               # Other packages
├── package.json          # Root workspaces configuration
├── turbo.json            # Turbo build pipeline
├── tsconfig.base.json    # Base TypeScript configuration
└── .changeset/           # Changesets configuration
```

## Package Manager

This monorepo supports two package managers. **Bun is canonical** (primary); pnpm is supported for contributors who prefer it.

| | Bun | pnpm |
|---|---|---|
| Role | Primary / canonical | Secondary / contributor |
| Lockfile | `bun.lockb` (committed) | `pnpm-lock.yaml` (gitignored) |
| Workspace config | `package.json#workspaces` | `pnpm-workspace.yaml` |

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
