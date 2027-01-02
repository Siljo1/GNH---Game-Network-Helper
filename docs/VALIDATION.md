# Validation — GNH 0.7.172

## 0.7.172

The catalog audit checks the IPX-only TOCA 2 profile and the dedicated and ordinary Wheel of Time presets. The GTA Connected copy test checks all 27 bundled files, preserves a customized XML file, and restores a missing script. These checks cover source and file behavior. Windows gameplay and Internet connectivity require separate paired runs.


## 0.7.165 — On-demand downloads and C&C networking

In 0.7.164 the ZHR HOST sent 9,022 gameplay packets and received 8,824 over direct GNH P2P. The JOIN counters matched in reverse. The two processes used loopback on UDP 8086 and 8088. Neither side reported a local delivery failure or relay gameplay traffic. RA3 1.9 and 1.12 also recorded matching gameplay counters on private endpoints. Confirm Internet play on separate networks with positive public P2P gameplay counters in both directions. Check the relay counters separately.

For 0.7.165, the Patch flow has checks for user cancellation, installation during a session, progress and listener cleanup. The native file checks cover incorrect lengths, SHA-256 mismatches and preservation of other files. Before release, test a fresh installation and an existing installation on Windows. The catalog checks cover all 263 labels. The OpenSoldat and emulator label changes do not represent new paired gameplay tests.

## 0.7.149 — HOTD2RE packet delivery

The maintainer tested the local Windows build on two PCs. HOTD2RE connected via private code over direct P2P. The host sent 5,590 H2NP packets and received 5,636. The client counters matched in reverse with zero reported drops. The largest host datagram was 3,982 bytes. This test does not cover relay fallback or the unsigned installer built from this source.

Earlier Windows tests covered the Silent Hill GNH room, Jazzpunk TCP and Mega Man X gameplay. The Mega Man X test did not rule out additional LAN traffic. DOSBox internet recovery still needs a live test.

## 0.7.148 — HOTD2RE private lobby

Local two-player code matching and loopback H2NP transport. Socket simulations cover valid and rejected joins. Live Windows verification pending.

## 0.7.147

Check Silent Hill room translation and direct hotd2-re launch arguments. Confirm gameplay counters on both PCs during a live Windows test.

## 0.7.146 test scope

Four game profiles were configured from paired native captures. Host and Join launch plans and metadata were checked. Silent Hill and Mega Man X discovery fields were checked with captured messages. A loopback simulation carried a Silent Hill gameplay datagram both ways. Test actual gameplay on two Windows machines before claiming GNH compatibility. In particular, check UDP 25567 sharing and the dynamically advertised gameplay ports in Silent Hill. The initial bridge targets one guest.

DOSBox proxy simulations exercised direct traffic, relay fallback and return to direct with two peers. The harness used local sockets and substitute relay and peer transports. A live WAN session with DOSBox.exe is still needed.

## Cruis'n USA

The native LAN captures show a stream from the joining client to TCP 47630 on the host. Both directions contain racing model references. The client source port is ephemeral. The catalog label follows the maintainer's convention. In 0.7.144 both PCs reported game traffic over the same GNH TCP channel with direct P2P active. The channel was open for 5 minutes and 25 seconds.

## Native IPXWrapper

The previous development build completed Test Drive 5 on a mobile hotspot via UDPHub. Direct connectivity over that network remains unconfirmed. Verify the P2P counters and the two-player relay timing on Windows before publishing this build.

## Borderlands and IPXWrapper, 2026-12-18

The catalog includes 252 profiles. The four new entries follow its `tested`
label convention. Native LAN captures were available for each HOST and JOIN
pair. The shared play port was UDP 7777. LAN browser packets used UDP 14001,
and Borderlands 3 also showed traffic on UDP 8675.

A local replay used the four captured advertisements with matching test queries.
Each reply retained the session data and changed the advertised address to
localhost, including the Spark address length in Borderlands 3. Two local
P2P endpoints exchanged 412 sampled complete payloads unchanged. The test
used simulated signaling and game sockets. It did not launch the Windows games.

The maintainer then supplied paired Windows HOST and JOIN logs from GNH
0.7.134. Both ends reported direct P2P for all four profiles. The following
counts cover UDP 7777 only. For the first three games the final packet **and**
byte counts agree across both ends in each direction.

| Game | HOST to JOIN | JOIN to HOST | Counters |
| --- | ---: | ---: | --- |
| Borderlands - The Pre-Sequel | 10,000 | 3,235 | Final |
| Borderlands (Classic) | 3,242 | 2,381 | Final |
| Borderlands 2 | 7,177 | 2,658 | Final |
| Borderlands 3 | 3,544 | 3,809 | Last HOST sample |

The last Borderlands 3 JOIN sample precedes the HOST sample by six seconds.
The difference cannot establish packet loss. Discovery on UDP 14001 and
connection traffic on UDP 8675 agree across the two logs. These checks show
traffic through GNH and cannot exclude additional native LAN traffic.

The maintainer reported normal gameplay despite a HOST launch status error
in Borderlands 3. Those sessions predate the UAC reporting fix. A loopback
test reproduced the old premature exit on a nonblocking connection and
verified delayed, fragmented confirmation with the new reader. Run
`npm run check:road-rash-launch` to repeat the regression tests.

The follow-up Borderlands 3 Windows HOST test recorded `GNH LAUNCH CONFIRMED`
after UAC and normal play without a bridge error. All 85 samples over 14 minutes
showed two-way traffic on UDP 7777. The final sample recorded 67,342 packets
from the game and 69,867 sends to it. A launcher status warning appeared after
the second player left.

IPXWrapper was exercised using two local proxies, simulated signaling, a UDP
hub and a simulated stale public mapping. Data moved from fallback to direct,
back to fallback with an incomplete mesh and then back to direct. Each side
accounted for 11 direct sends and receives and 2 relay sends and receives.
The simulation does not establish which path was used by any remote players.

Recheck the UI with `npm run check:borderlands` and `npm run check:ipx-path`.
Use `npm run check:native-lan`, `npm run check:lobby-route` and
`npm run check:p2p-reliable` for native regressions. See the
[guide](USER_GUIDE.md#borderlands-lan).

## Catalog update, 2026-12-19

Run `npm run check:catalog-links` to verify the 16 display names, four forum
guides, mod and project buttons, and the two removed actions. The test exercises
the game card in a simulated browser and checks the URLs sent to the desktop
app. It does not open third-party pages. `npm run check:room-profile` covers
the exact current and older room titles and rejects partial names.

## Previous paired game checks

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
