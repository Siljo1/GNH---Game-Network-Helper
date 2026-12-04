# Changelog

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
