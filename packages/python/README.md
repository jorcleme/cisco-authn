# Cisco AuthKit

Stub package for Phase 2 implementation.

## Internal Package Access

Cisco packages should be installed through the Cisco Artifactory registry using your own Cisco account or your own read-only token.

Project-level `.npmrc` files should only contain the scoped registry mapping:

```ini
@cisco:registry=https://repo-art.cisco.com/artifactory/api/npm/npm-remote/
```

Authenticate separately at the user level, for example:

```bash
npm login --registry=https://repo-art.cisco.com/artifactory/api/npm/npm-remote/ --scope=@cisco
```

Never place personal Artifactory tokens in a project `.npmrc` or commit them to source control.
