# Source preparation validation

Prepared on 2026-12-04 from the supplied GNH 0.7.120 archive and the six native
projects supplied together by the maintainer.

## Passed in this preparation environment

- Root `npm ci` and `npm run check:ci`, also repeated successfully from a fresh
  exported source ZIP without a Git index or pre-existing dependencies: TypeScript/Vite, catalog/default consistency,
  profile/room launch checks, separate role settings, Prey, new game profiles,
  Bomberman/Minecraft options, explicit GGC2 patch behavior, saved argument preset
  DOM behavior, chat overlay, native binary staging and Relay Host cache diagnostics.
- Catalog documentation generated from the actual 235-profile object.
- Native staging tests include a fresh tree with no existing EXEs, malformed/stale
  PE inputs, idempotence, concurrent changes and failed-copy rollback.
- Relay Host `npm ci` and TypeScript/Vite production frontend build.
- Four relay payload Node tests.
- Thirteen Rust core tests, including the owned Minecraft process/console test.
- Both DSJ CMake test targets, built and executed on Linux.
- Actual pinned SDK/DOSBox/source bootstrap using PowerShell and full 7-Zip:
  every download and all three extracted payload binaries match expected SHA-256.
- Dependency notice generation: 512 installed/resolved package identities,
  283 distinct upstream notice texts and zero missing notices in this environment.
  The installed package set varies by platform; every Windows release must run
  its own notice generation and fail on missing notices.
- Windows x64 desktop Rust type/metadata compilation with the locked dependencies.
  A separate Linux build-resource adapter was used; it does not exercise the real
  Windows linker, resource compiler or installer. Validation-only copies of input
  native binaries are ignored and excluded from the delivered source archive.
- Active workflow YAML, pinned action references, example XML and local
  documentation link targets checked. Tracked-file audit excludes generated
  EXE/DLL files, runtime data, personal config, caches and credentials.

## Still requires a Windows build and smoke test

This environment cannot link/run Windows executables. The optional Relay Host
Windows metadata attempt reached a native dependency requiring Microsoft's
`lib.exe`, which is unavailable here. This is an environment limit, not a passed
Relay Host native build. No installer was linked or executed here.

Run the included **Windows build (unsigned)** workflow on GitHub, then install
and smoke-test that artifact on Windows before publishing it. That run compiles
all six native applications, both PCem shims, Relay Host and the actual desktop
installer from the public tree. Ordinary Linux CI does not replace it.

This preparation does not retest games or certify every network packet. Existing
profile status reflects the supplied project's tests. No signing request was
submitted, no certificate was issued and no release was pushed by this preparation.

## Longbow 2 update, 2026-12-08

0.7.127 incorporates the tested 0.7.126 separate-port routing and combines the
low-ping patch with TEST4. The maintainer reported successful local two-player
shared-cockpit flight for the same byte changes. Earlier alpha notes in the
0.7.125 document describe the situation before that test.

Validation for 0.7.127 is recorded in [the patch notes](LONGBOW2_0.7.127_SL.md).

### Checks for this source update

- Uspešna produkcijska gradnja TypeScript/Vite za GNH in Relay Host.
- Javni `npm run check:ci`: preverjeni katalog 240 profilov, novi profili,
  ročni gumb in blokada ob aktivni sobi, poti, argumenti in povezave.
- 19 uspešnih Rust core testov; dodatni test z dejanskimi igralnimi datotekami
  je bil zagnan ločeno in je uspešen za vsa štiri stanja FLIGHT3 ter ponovni klik.
  Datoteke igre za ta test niso vključene v repozitorij ali paket.
- 114 testov poti in migracije nastavitev; 16 preverjanj TCP/UDP in meritev;
  8 preverjanj zakasnelih/izgubljenih potrditev TCP prenosa.
- 53 izvedb dejanskih x86 Winsock rut v emulaciji procesorja.
- Uspešno preverjanje tipov/metadata celotne Windows x64 Rust aplikacije z
  zaklenjenimi odvisnostmi. Uporabljen je bil ločen adapter za vire v Linux
  okolju; produkcijski `build.rs` je ohranjen. To ni gradnja Windows EXE/NSIS.

Končni Windows installer zgradi lokalno ali z GitHub workflowom
**Windows build (unsigned)**; nato preveri gumb in igro na obeh računalnikih.

## Longbow 2 pause update, 2026-12-09

0.7.128 fixes the room lifetime of native UDP 26210 peers on HOST. The new
actual-socket regression fails with the previous 120-second expiry rule and
passes with the room-scoped reservation. See [the full checks and live-test
instructions](LONGBOW2_0.7.128_SL.md). No new game binary patch is required.

## 0.7.129 — Stardew Valley source preparation, 2026-12-10

- Paired maintainer-supplied native HOST/JOIN captures show a HOST UDP 24642
  socket and ephemeral JOIN UDP sockets. The native handshake and subsequent
  traffic use that port; the separate local Galaxy connection is not tunneled.
- Root `npm run check:ci` passed. The final forum mapping additionally passed
  `check:stardew`, the 241-profile catalog/default audit and production build.
- Both LOCAL and GITHUB frontends built successfully. Stardew role tests use
  actual configuration and launch functions, including stale dedicated flags,
  empty arguments, executable path, exact forum/store/wiki/thumbnail URLs.
- All 115 native route/config tests passed, including the Stardew contract and
  separate HOST/JOIN payload counters. All 19 Longbow transport/timing tests
  and 19 Rust core tests passed; the proprietary-original-files test remains
  intentionally ignored. Longbow patch data and profile bytes are unchanged.
- The complete Windows x64 Rust source passed `cargo check` in an isolated
  metadata-check project, using existing staged helpers and a validation-only
  build script. This does not link an EXE or exercise the NSIS installer.
- The supplied thumbnail URL returned HTTP 200 with image/webp content.
- Stardew shared gameplay through GNH still needs a Windows HOST/JOIN test.
  Its profile remains alpha, and no commercial game files are distributed.

## 0.7.130 — two survival co-op profiles, 2026-12-11

- Four maintainer-supplied native packet captures were inspected. The first
  Subnautica archive is labelled JOIN but contains the Nitrox server process
  and UDP 11000 listener. The other PC connects from an ephemeral UDP socket.
- Sky Co-op Reborn source (`Server.c_DefaultPort` and `Client.m_ConnectPort`)
  and both native captures agree on UDP 37855. The client starts its NetManager
  on an ephemeral port. The mod's manual IP parser accepts `address:port`.
  Separate LAN/platform traffic is not used as the game's route contract.
- Sky Co-op VoicePort is disabled upstream by default. An optional explicitly
  configured voice port keeps its native number through this profile's exact
  UDP mapping; voice was absent from the capture and has not been play-tested.
- Full `npm run check:ci` passed with 243 catalog profiles and both new game
  tests. LOCAL frontend build and survival/Stardew tests also passed.
- All 117 native route/config tests passed, including profile separation,
  stale-protocol/base rejection, per-role UDP payload counters and optional
  Sky Co-op voice-port policy. Nineteen Rust core tests passed; the proprietary
  original-game-file test remains intentionally ignored.
- Complete Windows x64 Rust code passed `cargo check` in a private metadata-
  check project with existing staged helpers and a validation-only build
  script. No Windows EXE or NSIS installer was linked or run here.
- Both supplied thumbnail URLs returned HTTP 200 / image/webp. The MelonLoader
  link is visible only for The Long Dark in Windows game mode and its click
  handler rejects other profiles/modes. Existing Prey footer tests still pass.
- Longbow patch data and profile bytes remain unchanged. Stardew Valley is
  marked tested after the maintainer's PC1/PC3 shared-play confirmation and
  matching 0.7.129 counters in both directions. Both new games remain alpha.

Primary references: [Nitrox server guide](https://nitrox.rux.gg/wiki/article/run-and-host-nitrox-subnautica-server),
[Nitrox join guide](https://nitrox.rux.gg/wiki/article/join-nitrox-subnautica-server),
[Sky Co-op Reborn source](https://github.com/Filigrani/SkyCoop/tree/Reborn).

## 0.7.130 — LOCAL installer correction (v2)

The first LOCAL archive accidentally included the public installer configuration
requiring LICENSE/PRIVACY/THIRD_PARTY/generated notices that the older local
build pipeline does not stage. The LOCAL v2 restores the previous local resource
map and local installer settings, with only the application version updated.
Every configured local resource path exists. The GITHUB configuration retains
its public license/notice resources and notice-generation build pipeline.
Both variants include direct forum guides for Subnautica (.934) and The Long
Dark (.935); the actual Help/Forum resolver was checked for both profiles.
The Windows installer still needs to be rebuilt on the maintainer's machine.
