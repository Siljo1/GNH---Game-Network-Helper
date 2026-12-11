# Changelog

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
