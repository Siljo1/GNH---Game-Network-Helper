# Changelog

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
