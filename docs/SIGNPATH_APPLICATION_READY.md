# GNH — SignPath application and project links

Status as recorded by the maintainer: **application submitted**. Provider
approval and signing integration are pending. The source workflow still builds
unsigned artifacts. Project links reviewed on 2026-12-13 for source **0.7.133**.

## Project links

| Purpose | Link |
| --- | --- |
| Name | Game Network Helper (GNH) |
| Owner | [Siljo1](https://github.com/Siljo1) |
| Repository | [Public source](https://github.com/Siljo1/GNH---Game-Network-Helper) |
| Published downloads | [Latest GitHub Release](https://github.com/Siljo1/GNH---Game-Network-Helper/releases/latest) |
| Windows builds | [Unsigned workflow and runs](https://github.com/Siljo1/GNH---Game-Network-Helper/actions/workflows/windows-build.yml) |
| License | [MIT](https://github.com/Siljo1/GNH---Game-Network-Helper/blob/main/LICENSE) |
| Third-party components | [Notices policy](https://github.com/Siljo1/GNH---Game-Network-Helper/blob/main/THIRD_PARTY.md) |
| Code signing policy | [Project policy](https://github.com/Siljo1/GNH---Game-Network-Helper/blob/main/CODE_SIGNING.md) |
| Privacy policy | [Privacy](https://github.com/Siljo1/GNH---Game-Network-Helper/blob/main/PRIVACY.md) |
| Support | [GNH forum](https://www.siljo-planet.net/forum/game-network-helper-gnh.6) |

The source version can be newer than the published installer. Use the actual
successful workflow run and source commit for any build evidence requested by
the provider; the workflow index above stays useful across releases.

## Project description for follow-up

Game Network Helper (GNH) is an MIT-licensed Windows desktop application that
helps players connect supported PC games using room codes. It prepares
game-specific local endpoints and supports direct P2P transport with relay
fallback, Direct IP UDP/TCP, IPXWrapper, DOSBox and PCem networking. The public
repository includes the optional Relay Host, all six C++ Screen Mirror helper
projects and C source for both PCem shim architectures. Commercial game files
and mods are installed separately. Game-specific routing uses local proxies
and, where needed, scoped hooks in user-selected game processes.

Siljo1 maintains the project and reviews official releases. Signing requests,
once enabled, require manual maintainer approval. Upstream components retain
their own licenses and identities. Distribution artifacts include notices and
exact upstream source archives.

## While awaiting approval

Keep repository and signing accounts protected with MFA, retain the review/build
history and keep project links current. Branch protection should require the
actual `source-checks` result. A single-maintainer project does not claim an
independent second reviewer. Keep account credentials and service tokens private.

After provider approval, configure the agreed signing stages for owned nested
helpers, application, installer and uninstaller. Add the required attribution
only when it accurately describes the accepted arrangement. See the
[signing policy](../CODE_SIGNING.md) and [application preparation notes](SIGNPATH_APPLICATION.md).
