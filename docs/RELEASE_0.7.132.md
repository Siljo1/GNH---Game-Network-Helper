> Historical source-release notes. Current source: [0.7.133](RELEASE_0.7.133.md); latest test status: [Validation](VALIDATION.md).

# Game Network Helper 0.7.132

Adds five game profiles, marked **tested** at the maintainer's request:

| Game | GNH transport | Default native ports |
| --- | --- | --- |
| Diablo First Person | TCP | 6112 |
| Tony Hawk's Underground 2 / THUG2 Co-op | TCP + UDP | UDP 5153, TCP 5154 |
| Penumbra: Black Plague | UDP | 7790 |
| Penumbra: Requiem | UDP | 7790 |
| Gothic 3 / G3 Together | UDP | 34567 |

Each profile has its own protocol identifier and keeps the supplied executable or co-op launcher. THUG2's game channel and the mod's story synchronization channel are forwarded separately. The new profiles use localhost endpoints and ignore stale dedicated-server selections.

The catalog includes the supplied store, wiki, mod and thumbnail links. THUG2 uses the neutral **Retail** store button. Diablo First Person also has a DevilutionX link; Gothic 3 has a Parallel Universe Patch link.

Penumbra: Overture's factory executable path is now `D:\Games\Penumbra Collection\Overture\overture.exe`. Existing manually selected paths remain intact.

This package includes the unpublished 0.7.131 GitHub updater repair and catalog classifications. Publishing 0.7.132 is sufficient; 0.7.131 does not need a separate release. Affected older updater clients must install 0.7.132 manually once after publication. Downloads remain on GitHub Releases.

The paired native capture files establish the native game endpoints. THUG2 Co-op's additional TCP story channel is documented in its upstream source. These captures were made without GNH; they do not themselves prove end-to-end forwarding by the newly added helper profiles. Automated validation covers both launch roles, saved settings, isolated port contracts and transport planning. Actual shared gameplay through GNH can be confirmed in the subsequent two-PC test.

Setup and publishing instructions: [COOP_GAMES_0.7.132_SL.md](COOP_GAMES_0.7.132_SL.md).
