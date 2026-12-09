# Game Network Helper (GNH)

Current source version: **0.7.128**. [Release notes](docs/RELEASE_0.7.128.md) ·
[Longbow 2 Patch instructions](docs/LONGBOW2_0.7.128_SL.md).

![Siljo Planet](public/branding/siljo-planet.webp)

**Play supported PC games together using a room code.** GNH prepares local
network endpoints and game-specific routing, tries direct peer connections,
and keeps a compatible relay available as fallback.

[Slovensko](README.sl.md) · [User guide](docs/USER_GUIDE.md) ·
[Build from source](docs/BUILDING.md) · [Game catalog](docs/SUPPORTED_GAMES.md) · [Validation](docs/VALIDATION.md) ·
[Help / Forum](https://www.siljo-planet.net/forum/game-network-helper-gnh.6) ·
[Discord](https://discord.com/invite/ZqGRBGF8JV)

## What it does

- Direct IP UDP/TCP game profiles, with separate HOST and JOIN settings.
- IPXWrapper profiles, DOSBox IPX and PCem networking modes.
- A catalog of 240 profiles, plus the embedded DOSBox game catalog, with
  executable paths, launch arguments and links to individual game guides.
- Game-specific LAN discovery and routing where supported; no VPN adapter is
  required for the local tunnel modes.
- Optional dedicated-server launching for supported profiles, Minecraft Java
  server options and saved server argument presets.
- Screen Mirror helpers for six DOS games, built from the C++ sources in this
  repository.
- Optional **www.siljo-planet.net : Relay Host**, offered as an unchecked
  installer option for people who want to operate a relay.
- Session logs, room chat and a game overlay for selected profiles.

The helper does not include commercial games, ROMs, mods, game servers or game
licenses. Install a compatible game/mod separately and follow its profile guide.
Some profiles are marked **alpha**. A **tested** marker records the tests
reported for that profile, not a guarantee for every game version, mod or NAT.

## Getting started

Use the Windows installer from this repository's **Releases** page when an
official release has been published. At this source snapshot, signing is not
configured; see the [Code signing policy](CODE_SIGNING.md).

1. Select the same game and compatible version on both computers.
2. The HOST chooses **Host** and creates a room. Start hosting inside the game
   or use the profile's supported dedicated-server option.
3. The other player enters the room code and chooses **Join**.
4. Follow the displayed game address or use the game's multiplayer menu as
   directed by the profile guide. The local address and port vary by profile.

Use the logs to distinguish transport readiness, actual game payloads and a
successful playable session. `DIRECT P2P ACTIVE` alone is not gameplay proof.

## Build and contribute

The supported desktop target is **Windows x64**, using Tauri 2, Rust,
TypeScript/Vite and Visual Studio C++ tools. A complete source build also
builds the native helpers and both PCem shim architectures. Start with
[BUILDING.md](docs/BUILDING.md); do not copy binaries from a previous build.

Pull requests, reproducible bug reports and game requests are welcome. Read
[CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md). Report ordinary problems in GitHub Issues,
the forum or Discord; remove private information from shared logs.

## Repository map

| Path | Purpose |
| --- | --- |
| `src/`, `public/` | Desktop UI and chat overlay |
| `src-tauri/` | Rust desktop backend, game profiles and Windows installer |
| `screenmirror-projects/` | Six native C++ helper projects and DSJ tests |
| `pcem-libpcap-shim/` | C source for the x86/x64 local PCem adapters |
| `relay-host/` | Optional Relay Host UI, backend and relay payload sources |
| `tools/`, `.github/workflows/` | Checks, dependency preparation and CI |
| `third_party/` | Pinned upstream inputs and license notices |

## Code signing policy

Signing is **not active** in this source package. Publishing source on GitHub
does not itself provide a certificate. See the [Code signing policy](CODE_SIGNING.md)
and [SignPath application guide](docs/SIGNPATH_APPLICATION.md). Official release
approval remains a maintainer decision even after a provider accepts the project.

## Privacy and license

Read [PRIVACY.md](PRIVACY.md) for startup requests, relay/peer connections,
logs and optional downloads. GNH-owned source is [MIT licensed](LICENSE).
Upstream components retain their own licenses; see [THIRD_PARTY.md](THIRD_PARTY.md).
Game names and trademarks belong to their respective owners.
