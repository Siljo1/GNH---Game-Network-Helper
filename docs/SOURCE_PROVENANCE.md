# Source provenance

The initial public repository was prepared from the maintainer-supplied GNH 0.7.120 project
and six native C++ projects. The desktop input already includes the 0.7.120
forum mappings and per-role defaults. Public-source preparation changes build
and publication files, license notices, generic PCem example addresses and owned
Windows product metadata; it does not replace game protocols.

All six native sources are under `screenmirror-projects/`. Their CMake project
versions remain DSJ 1.6.1, FIFA 2.6.3, International Tennis 0.6.2, NBA Jam TE 1.8.3,
Rise of the Robots 0.5.2 and Super Off Road 0.5.2. Windows product metadata uses
the root GNH version. Game data, DOSBox user installations, logs, personal INI
files and native build outputs were excluded.

Root MIT licensing covers maintainer-owned work. Upstream imports and dependencies
retain their notices. The Npcap SDK is an external build input; upstream DOSBox
and SDL binary/source inputs are pinned in `third_party/dependencies.json`.
Runtime game/mod files are installed separately by the user.

Old patch backups, local caches, generated resource staging, machine-specific
build logs, bundled executables and the unused `src/main.rs` snapshot were
excluded from the public tree. The actual Rust entry point is
`src-tauri/src/main.rs`. The private live config is not included.

## Current source

The current source version is **0.7.133**. Subsequent changes include the
Longbow patch and pause handling, Stardew Valley, Subnautica and The Long Dark,
the TypeScript 7/classic-API split, the GitHub updater repair and five more
co-op profiles. See [Changelog](../CHANGELOG.md), [the catalog](SUPPORTED_GAMES.md)
and [current validation](VALIDATION.md). These additions retain separately
installed commercial game/mod files and the original source-license boundaries.
