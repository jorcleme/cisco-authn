# Draft: cisco-authkit Phase 1

## Requirements (confirmed)

- Monorepo with bun workspaces (NOT pnpm — not installed)
- Turborepo for task orchestration, Changesets for versioning
- Phase 1: Full monorepo scaffold + complete CLI with SvelteKit + OpenID Connect as first E2E path
- CLI tool: `create-cisco-authkit` using `@clack/prompts`
- Template approach: Static files + String.replace() (no Handlebars/EJS)
- Tests: YES — bun test for CLI logic (substitution, scaffolder, types)
- Build: tsup for CLI (shebang banner), bun as default runtime
- Other framework packages: stubs only in Phase 1

## Technical Decisions

- Package manager: bun workspaces (workspaces[] in root package.json)
- Template engine: String.replace() with {{VARIABLE}} placeholders for .env, AUTH.md, cisco-auth.config.ts
- Most template files: static copies (real .ts/.svelte files, IDEs parse them correctly)
- Build: tsup with banner for #!/usr/bin/env node injection
- CLI framework: @clack/prompts group() with { results } pattern for conditional decision tree
- Auth flows collapse to 4 canonical patterns (not 45 Cartesian combinations)

## Auth Flow → Template Mapping

- client-credentials → API leaf nodes (any audience)
- auth-code-pkce → SPA leaf nodes (any audience)
- auth-code-server → Web App + OpenID leaf nodes (any audience)
- saml → Web App + SAML leaf nodes (any audience)

## Template Architecture

- Two-axis: auth-flows/ × framework-wiring/
- Phase 1 implements: auth-code-server + sveltekit (full) — others are stubs
- shared/ contains: env.example, AUTH.md, cisco-auth.config.ts (with {{}} placeholders)

## Research Findings

- create-svelte, create-next-app, create-astro: all use static files + code substitution
- @clack/prompts group({ results }): conditional options based on previous answers
- tsup banner: { js: '#!/usr/bin/env node' } for shebang injection
- Turborepo pipeline: build.dependsOn ["^build"], dev.cache false
- Changesets: .changeset/config.json with baseBranch: main

## Scope Boundaries

- INCLUDE: Monorepo scaffold, full decision tree CLI, SvelteKit + OpenID templates (E2E)
- INCLUDE: Stub packages (core, sveltekit, nextjs, nuxt, python adapters — package.json only)
- INCLUDE: bun test unit tests for scaffolder/substitution/types
- EXCLUDE: @cisco/authkit-core implementation (Phase 2)
- EXCLUDE: Framework adapter implementations (Phase 2)
- EXCLUDE: NextJS, Nuxt, Python, ts-lib full templates (Phase 2)
- EXCLUDE: Python package implementation (Phase 2)
- EXCLUDE: Publishing to npm/Artifactory

## Cisco-Specific Endpoints (pre-filled in templates)

- Token endpoint pattern: {issuer}/v1/token
- Auth endpoint pattern: {issuer}/v1/authorize

## Open Questions

- None remaining
