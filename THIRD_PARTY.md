# Third-party components

The MIT license at the repository root applies to GNH-owned work. It does not
replace upstream licenses, game licenses or trademarks.

| Component | Use | License/source handling |
| --- | --- | --- |
| Tauri, Rust and npm dependencies | Desktop and build tooling | Lockfiles pin versions/checksums; `npm run generate:notices` collects installed package notices and a dependency inventory |
| DOSBox 0.74-3 | Optional Relay Host IPX service payload | GPL-2.0-or-later; official unmodified binary and exact source archive fetched by the dependency script |
| SDL 1.2.13, SDL_net 1.2.7 | Official DOSBox runtime libraries | LGPL-2.1-or-later; unmodified upstream files, source archives and license copies |
| Npcap SDK 1.15 | Windows compile/link input for pcap | Build-only SDK fetched separately; no Npcap driver or installer redistributed |
| Caddy, Python, Node.js | Optional Relay Host runtime downloads | Obtained by explicit runtime preparation; preserve upstream licenses/signatures |
| Games, engines, ROMs and mods | External programs selected by the user | Not supplied by this repository; follow their individual licenses |

`third_party/dependencies.json` records upstream download URLs, exact versions
and SHA-256 values, including the three DOSBox payload files. No upstream
executable is stored in this source repository. Use
`tools/prepare-windows-deps.ps1` to prepare a build.

The release workflow packages the upstream source archives and dependency notices
alongside the installer. Publish all those files together, including the exact
`.crate` archives for MPL-covered dependencies used by the build. Keep license
and copyright notices intact; do not rely on a source URL alone for distributed
copyleft binaries. DOSBox is an independent executable, not linked into GNH.

The Node/Rust notice generator writes `third_party/generated-notices/`. This is
generated output, included in installed resources and release artifacts, not
committed source. Pinned upstream notice overrides cover packages that omit their
license file from the published archive. Run the generator after dependency
updates and review missing notices before distributing a release.

Npcap runtime use, if a selected adapter mode needs it, requires the user's own
installation under Npcap's terms. The SDK download does not install a driver.
See [Npcap redistribution information](https://npcap.com/oem/redist).

The six Screen Mirror projects and the PCem shim source were supplied as part of
GNH. Their game data is excluded. See [source provenance](https://github.com/Siljo1/GNH---Game-Network-Helper/blob/main/docs/SOURCE_PROVENANCE.md).

## Optional GNH LAN engine

The ZHR Patch action downloads the separate modified LAN engine and its
[license](tools/gnh-lan/LICENSE.md) from Siljo Planet. See [source revision,
modifications and build steps](tools/gnh-lan/README.md). GNH's MIT license
does not cover the engine. Distribute its corresponding source and notices
alongside the engine. The helper package contains no ZHR game assets.

## GTA Connected server resources

The source includes the maintainer-supplied GTA Connected XML presets and
resource scripts under `src-tauri/src/gta_server_files`. The GTA games, GTA
Connected launcher and Server.exe are separate installations. See
[GTA Connected](https://gtaconnected.com/) for the runtime.
