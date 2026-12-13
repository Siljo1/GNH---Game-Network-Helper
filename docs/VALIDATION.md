# Validation — GNH 0.7.133

Current documentation review: **2026-12-13**. The catalog contains **248 profiles**,
including the five games added in 0.7.132. All entries on the published catalog
page are labelled `tested` at the maintainer's request. This is a reported-test
classification; it is not a claim of exhaustive independent testing of every
profile, game version, emulator, mod or network.

## Latest paired game checks

On 2026-12-13 the maintainer supplied HOST/JOIN logs from GNH 0.7.133 and reported
successful joins for the five new games. THUG2 was then retested using the mod's
F10/F11 flow and the localhost address, with successful shared gameplay reported.

| Game | Evidence through GNH | Scope |
| --- | --- | --- |
| Diablo First Person | TCP 6112 traffic on both sides, matching channel 1135923397 | Maintainer's successful joined session |
| Penumbra: Black Plague | UDP 7790 sent through the helper; HOST reply delivered to JOIN | Maintainer's successful joined session |
| Penumbra: Requiem | UDP 7790 sent through the helper; HOST reply delivered to JOIN | Maintainer's successful joined session |
| Gothic 3 / G3 Together | UDP 34567 sent through the helper; HOST reply delivered to JOIN | Maintainer's successful joined session |
| THUG2 Story Co-op | TCP 5154 channel 119900117 and UDP 5153 request/reply; both direct P2P paths active | Maintainer's successful F10/F11 co-op test |

For THUG2 the first attempt used the ordinary LAN browser and produced no
observed game traffic in GNH. That attempt did not establish helper routing.
The successful retest recorded TCP traffic at 08:08:16 and UDP send/reply at
08:08:23–24. See [the setup guide](COOP_GAMES_0.7.132_SL.md).

These observations establish the traffic seen through the helper together with
the reported playable sessions. They do not prove the absence of all additional
LAN/platform traffic or identical behavior on every other setup.

## Automated source validation already completed for 0.7.133

- The complete public `npm run check:ci` passed after applying the cumulative
  source patch over the public 0.7.130 baseline.
- The LOCAL frontend production build and game/profile checks passed.
- All **120 native route/config tests** passed with no failures.
- The production Forum/help resolver returned the five supplied direct threads;
  existing mappings and category fallbacks were preserved.
- The game defaults, all game modules and updater implementation matched
  0.7.132 byte for byte; the 0.7.133 application changes added links/version text.
- ZIP integrity and each source file's SHA-256 were verified for both source packages.

These checks were performed during preparation of the 0.7.133 source packages.
They are not a claim that a Windows installer or actual Windows game ran in the
Linux preparation environment. A Windows installer must come from the normal
Windows build and be tested by its maintainer before release.

## Earlier confirmed gameplay

Stardew Valley was confirmed by the maintainer on PC1/PC3, with matching
HOST/JOIN totals: 543 packets / 36,208 bytes in one direction and 580 packets /
135,455 bytes in the other. See [Stardew notes](STARDEW_VALLEY_SL.md).

The maintainer also reported successful Subnautica/Nitrox and The Long Dark/
Sky Co-op sessions through GNH. Their profiles retain UDP 11000 and UDP 37855;
see [survival co-op setup](SURVIVAL_COOP_0.7.130_SL.md). Optional Sky Co-op voice
was not part of the supplied confirmation and requires its own test.

Penumbra: Overture, Thief II, Gothic and Gothic II were confirmed in the earlier
paired tests recorded in [the four-game notes](NEW_GAMES_0.7.121_SL.md).
Longbow 2's low-ping plus TEST4 combination and manual Patch action were
maintainer-tested in shared-cockpit play. The separate long-pause fix has
actual-socket regression coverage; see [Patch](LONGBOW2_0.7.127_SL.md) and
[pause notes](LONGBOW2_0.7.128_SL.md) for the scope of those checks.

## Reproducing checks

Use the commands and prerequisites in [BUILDING.md](BUILDING.md). The current
Linux workflow runs the frontend/source checks, relay tests, Rust core tests
and DSJ tests. The native route harness is available separately as
`npm run check:native-lan`. For each game test, retain both roles' logs, the
entered endpoint and the visible session result.

The initial source-preparation record is archived in
[VALIDATION-0.7.120.md](VALIDATION-0.7.120.md). Versioned release notes describe
the state when those changes were prepared; use this page and the current
[catalog](SUPPORTED_GAMES.md) for the latest recorded status.
