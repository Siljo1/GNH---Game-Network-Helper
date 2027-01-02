# GNH LAN 0.7.164 for two players

This experimental profile targets the original Windows x64 build
`2026.12.6-dev+4793112ec`. The patch checks the original EXE against
`09331cb7e780eb049a838abfa5952e190ed6ef1d9bc27a1c86b3a3664130ccb5`.
Keep the original game installation, its data pack, x64 runtime files and maps on both PCs.

## Install from GNH 0.7.172

Normal portable and installer builds skip the engine entirely. Do not run the optional engine build to package GNH. **Patch** gets any missing files from [Siljo Planet](https://www.siljo-planet.net/ab/netplay/GNH/Zero_Hour_Remastered_Patched/) over HTTPS. The client checks the following exact release files.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| GNH-LAN64.exe | 30,208,000 | `9d25a047fab74f477bf48d2a338cce14f143820610de4614325c864df5c8f41c` |
| GNH-LAN64-LICENSE.md | 37,351 | `aafe9ca8ad6448657385769ce5b3259eff9ef81890356734a63151f9fb4ba4b2` |

A verified install from 0.7.164 can be reused. HOST and JOIN check local files and never initiate the download. If a file differs, move it aside and use Patch again.

## Optional engine build for maintainers

To rebuild the separate engine, use x64 Visual Studio C++ Build Tools, Windows SDK and Node.js. The upstream libraries target MSVC 14.51. The VS 2022 path generates an isolated v143 triplet for the active 14.3x or 14.4x compiler. The script uses the source revision and data compatibility version from the original x64 game.

Run `build-gnh-lan.cmd` from the GNH project root. Optional `build-gnh-lan.cmd --check` only checks tools and exits without downloading or building. The regular command searches PATH, Visual Studio, common installation folders and its own cache. If needed, Windows curl and tar download and extract portable CMake 3.31.10, Ninja 1.13.1 or MinGit 2.56.1.2 from the publishers' GitHub releases. Each archive is checked against its pinned SHA256 before extraction. No global installation or permanent PATH change is made. You may instead supply CMake 3.28 or later, Ninja and Git on PATH.

The script uses the upstream `win64-vcpkg` preset and the `z_generals` target. It keeps sources and build files under `%LOCALAPPDATA%\GNH\lan164`. For an existing compatible vcpkg checkout, set `GNH_VCPKG_ROOT` to its absolute path. Set `GNH_BUILD_JOBS` to reduce the default of four parallel jobs. If a partial checkout or changed inputs prevent a retry, move the work directory aside first.

The output is `src-tauri\target\gnh-lan-164\GNH-LAN64.exe`. For a new release publish the engine separately with its license and matching source. Update the sizes and SHA-256 pins in `src-tauri/src/zhr_options.rs` to match those exact published bytes. Retain the previous download location for existing clients.

## Play and verify the connection

1. Close the game and stop any previous GNH session. On each PC select the original `GameData\ZeroHourRemastered64.exe`, click **Patch** once and confirm. The folder must be writable. Leave the original path selected. The new files are `GNH-LAN64.exe` and `GNH-LAN64-LICENSE.md`. A different file at either destination stops installation. Move it aside manually if appropriate.
2. Keep automatic game launch enabled. Create the GNH room on HOST. On JOIN enter the room code. Let GNH launch both games with their assigned roles.
3. On both PCs open **Multiplayer > Network** with distinct player names. HOST creates a game. JOIN selects it from the list. Skip Direct IP. Use matching maps and start a match.
4. Check for **GNH game traffic in both directions · UDP 8088** during play. In both logs check that `ZHR gameplay FINAL TX/RX` has two positive counts and no delivery failures. For a direct Internet test use separate networks, check that `C&C P2P` shows increasing public endpoint gameplay TX and RX, and check that relay gameplay TX/RX stays at 0/0. A visible lobby or private endpoint on the same LAN alone cannot confirm Internet play.

The modified engine uses 127.0.0.1 for HOST and 127.0.0.2 for JOIN. GNH reserves the opposite address locally on UDP 8086 for the lobby and 8088 for gameplay. It filters the game's sockets by executable path, address and port. The existing GNH transport prefers P2P with relay fallback. This profile needs no driver, additional adapter address or elevation. To undo, close both programs and remove only the two installed GNH files. The original executable and Options.ini are left alone by the patch.

## Source and redistribution

Independent GNH LAN modification dated 2026-12-30. The build downloads [the upstream source at the matching revision](https://github.com/DoMiNaToRuk2/ZeroHourRemastered-Engine/tree/4793112ec618b677750fd40993236a6bf02773fc). The build script adjusts LANAPI.cpp, git_watcher.cmake and version-info.cmake and adds GnhLan.h. For VS 2022 include the generated triplet and windows-tools.cjs with the build scripts. The inherited game engine is distributed under GPL-3.0-or-later with the additional terms in LICENSE.md. Keep the upstream notices. When sharing the engine, provide its complete corresponding modified source and build scripts with the license and notices. Keep game assets separate. This patch includes no original game executable or assets.
