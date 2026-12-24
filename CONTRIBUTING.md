# Contributing to GNH

Use GitHub Issues for bugs and game requests, and pull requests for proposed
changes. For a vulnerability, follow [SECURITY.md](SECURITY.md) instead.

## Development

Follow [BUILDING.md](docs/BUILDING.md). Use Node.js 24.x (24.15.0 or later) and the checked-in lockfiles.
Run `npm ci`, `npm run check:ci`, the Relay Host frontend build and relevant native
tests before proposing a change. The Windows workflow builds the real installer;
Linux checks do not replace a Windows build or game test.
For documentation-only changes, check catalog data, Markdown links and publication
requirements; a new application version or installer is not required.

Keep changes scoped to the intended game handler. Shared transport changes need
checks for existing profiles. Preserve room-code compatibility and per-role
settings. Explain the problem, resulting behavior and validation in your PR.
Do not mark a profile tested solely because the peer tunnel is ready.

Never commit personal config files, logs, tokens, private keys, game files,
compiled binaries or generated dependency folders. Third-party additions need a
source URL, version, checksum and compatible license. Update notices when changing
dependencies. Original contributions are submitted under the repository MIT
license; do not relicense upstream code or submit code you cannot license.

Before a release, update the root/Relay Host npm and Cargo versions, Tauri
metadata and the PCem shim version resource together. The native helpers obtain
the GNH product version from the root package; their internal protocol versions
remain separate. Update the changelog and repeat the Windows build.
