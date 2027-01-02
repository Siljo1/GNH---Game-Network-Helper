# Changelog

Current source version **0.7.172**. See [Validation](docs/VALIDATION.md) for test coverage.

## 0.7.172 — GTA Connected and profile updates

- Add missing GTA Connected server resources and XML presets for GTA III, Vice City, San Andreas and GTA IV with **Add server files**. Existing files are kept.
- Use IPXWrapper for retail Re-Volt and TOCA 2 Touring Cars. Update IPX room matching and keep RVGL separate.
- Launch Red Alert 3 with RA3.exe and link to RedAlert3World. Update TurboRivals version selection and keep its launcher and server at standard user privileges.
- Separate **Add to host** from firewall repair for NFS Underground and Rivals. Show the exact Windows hosts mapping before the user approves it.
- Wait up to 90 seconds for an OpenRCT2 park, handle individual refused connections in Rivals, and update OpenClonk connection handling.
- Update Dark Colony drive letters after ISO mounting. Add dedicated arena defaults for The Wheel of Time and show F10/F11 in the THUG2 co-op instructions.
- Split the 262-profile catalog into a cacheable JavaScript module and load Minecraft options on demand.

## 0.7.165 — Game profiles and on-demand ZHR installation

- Add profiles and guides for Zero Hour Remastered, Red Alert 3, Midnight Club Los Angeles, OpenKeeper, Soldat and OpenSoldat.
- Download the optional ZHR engine and license through Patch. Reuse verified 0.7.164 files. Normal GNH builds omit the 30 MB engine.
- Add C&C P2P gameplay counters, local OpenKeeper and G-Force setup and links to MM2Hook and SilentPatch.
- Update the catalog to 263 TESTED labels. See the [release notes](docs/RELEASE_0.7.165.md) for verification scope.

## 0.7.149 — HOTD2RE packet delivery

Fix large HOTD2RE welcome packets, track reassembly and allow retries after eight seconds of inactivity. Update jsdom to 31.3.0.

## 0.7.148 — HOTD2RE private lobby

Local two-player code matching and loopback H2NP transport. Socket simulations cover valid and rejected joins. Live Windows verification pending.

## 0.7.147 — Direct co-op routing

Separate Silent Hill forwarded rooms from LAN entries and launch hotd2-re in direct mode.

## 0.7.146 — Four multiplayer profiles and DOSBox diagnostics

- Add Silent Hill, Jazzpunk: Director's Cut, Mega Man X and The House of the Dead 2.
- Report DOSBox traffic and direct path latency. Prefer DOSBox.exe for IPX relay rooms.

## 0.7.145 — Build dependencies

- Require Vite 6.4.6 or later within v6 for Relay Host. The main app stays on Vite 8.4.2.

## 0.7.144 — Head to Head

- Launch the HD mod with the selected player role and add the forum guide.

## 0.7.143 — Cruis'n USA

- Add a direct TCP profile for the HD mod, with manual in-game hosting and joining through 127.0.0.1.

## 0.7.142 — Borderlands LAN and IPXWrapper

- Add native UDP routing, two-player relay RTT and jitter, and P2P handshake diagnostics.

- Add four Borderlands profiles with LAN searches, local game addresses, Steam, PCGamingWiki and game-specific forum links.
- Rename 16 profiles, including Borderlands (Classic) and Captain Claw. Keep previous names for room lookups and search.
- Add 12 mod and tool links, update the 0 A.D. button and remove redundant buttons from Diablo First Person and Minecraft Java Edition.
- Wait for delayed game startup reports after Windows administrator approval. A closed status connection before confirmation now produces a launch warning.
- Refresh the IPXWrapper public endpoint while waiting for peers and keep the fallback available during path changes.
- Separate game packet counts from control traffic and show recent direct RTT for a two-player session.

## 0.7.133 — direct guides and current documentation

- Add direct Forum/help threads for Diablo First Person, Gothic 3, Penumbra:
  Black Plague, Penumbra: Requiem and Tony Hawk's Underground 2.
- Carry the unpublished 0.7.131 and 0.7.132 changes in one cumulative source package.
- Record maintainer-confirmed 0.7.133 joins and helper traffic for all five games,
  including THUG2's successful F10/F11 co-op flow over UDP 5153 and TCP 5154.
- Refresh the 248-profile documentation with mod/engine links and all entries
  marked tested at the maintainer's request. Update build, update, game and
  SignPath application documentation without changing the application version.

## 0.7.132 — five co-op profiles

- Add Diablo First Person, THUG2 Story Co-op, Penumbra: Black Plague,
  Penumbra: Requiem and Gothic 3 / G3 Together with isolated game identities.
- Forward THUG2 game UDP 5153 separately from story-sync TCP 5154.
- Add the supplied launchers, store/wiki/mod links and thumbnails, plus the
  separate DevilutionX and Parallel Universe Patch links.
- Change Penumbra: Overture's factory path to the Penumbra Collection directory;
  preserve previously selected custom paths.

## 0.7.131 — GitHub updater and reported catalog status

- Follow validated HTTPS redirects when downloading GitHub Release installers;
  retain installer/hash verification and remove incomplete downloads.
- Include checks for redirect limits, loops, malformed targets and partial transfers.
- Mark game profiles tested at the maintainer's request while preserving game routes.
- Affected older clients need one manual installation of a new published build.

## 0.7.130 — Subnautica Nitrox and The Long Dark Sky Co-op

- Add separate native-IP UDP profiles for Subnautica Nitrox (11000) and
  The Long Dark Sky Co-op Reborn (37855), with supplied launcher/game paths,
  Steam/wiki/mod links, thumbnails, role instructions and UDP flow counters.
- Add the MelonLoader dependency link only for The Long Dark.
- Add the direct Subnautica and The Long Dark forum guides; correct the LOCAL
  installer configuration to match the local build pipeline.
- Mark Stardew Valley tested after paired 0.7.129 counters and maintainer-
  confirmed shared gameplay. Preserve the existing Longbow patch and pause fix.
- Both new games remain alpha until paired gameplay through GNH is verified.

## 0.7.129 — Stardew Valley native co-op

- Add a separate Stardew Valley profile using UDP 24642, manual in-game hosting
  and localhost Join LAN Game, with empty launch arguments and in-game hosting.
- Add the supplied executable path, GOG/PCGamingWiki links, thumbnail and
  passive UDP counters. Native paired captures establish the route; the
  profile remains alpha until shared gameplay through GNH is tested.
- Preserve the tested Longbow 2 patch and pause handling, and the CSS import fix.

## 0.7.128 — Longbow 2 UDP peer lifetime during pauses

- Keep Longbow 2's established HOST-side UDP 26210 peer socket for the room
  lifetime. The shared 120-second idle cleanup could otherwise lose the
  endpoint remembered by the game and prevent JOIN from resuming after pause.
- Release the reservation on room stop/reset and preserve other profiles'
  expiry rules. Add the peer's reserved endpoint to the HOST log.
- Add actual-socket regressions for HOST-first resume at/after 120 seconds,
  multiple players, ten-minute simulated inactivity, and socket cleanup. The
  same tests fail when the old expiry rule is restored.
- Retain the existing low-ping + TEST4 patch and TCP behavior. Live Windows
  pause validation is required; see the 0.7.128 Longbow notes.

## 0.7.127 — Longbow 2 combined patch and cumulative game additions

- Replace the Longbow 2 Patch low ping action with **Patch**: apply the existing
  low-ping deltas and the four-byte TEST4 16 Hz native player update together.
  Detect all four supported FLIGHT3 states and mixed low-ping file sets.
- Preserve legacy backups and use verified pre-patch snapshots keyed by source
  SHA-256. Validate the complete file set before any game write and roll back
  attempted writes on failure. Patching remains opt-in with the game closed.
- Carry TCP lobby and UDP flight independently; keep native 26210 separate from
  helper 40000, migrate old saved settings, and enable actual flight UDP counters.
- Include continuous TCP delivery timing, stale native ping ages and scoped
  delayed/lost ACK handling from the intermediate Longbow releases.
- Include Penumbra: Overture, Thief II: The Metal Age, Gothic, Gothic II and
  Jane's Longbow 2, with direct Help / Forum links. Preserve tested local play
  status with the specific game-version/network limits in the profile notes.
- Keep the already merged Relay Host TypeScript CSS type declaration fix and
  align public owned product metadata with 0.7.127. Signing remains pending.

## 0.7.120 — public source preparation

- Preserve the supplied 0.7.120 game catalog, forum links, per-role defaults and
  game routing behavior.
- Include all six Screen Mirror C++ projects and build owned helper binaries
  from source instead of retaining prebuilt executables.
- Add MIT licensing for owned code, English/Slovenian documentation, contribution,
  security, privacy and code signing policies.
- Add portable source checks, dependency notices and GitHub-hosted CI/Windows builds.
- Replace machine-specific build paths with detected Visual Studio and a pinned
  SDK/bootstrap procedure. Remove local logs, settings, caches and old patch backups.
- Align Relay Host and owned Windows product metadata with GNH 0.7.120 for future
  signing. Relay Host's existing title, package identity and runtime behavior remain.

Signing is pending provider approval and configuration. This source preparation
is not a new game-networking patch or a claim of a completed signed release.
