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
