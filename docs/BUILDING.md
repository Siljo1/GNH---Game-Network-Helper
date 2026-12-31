# Building GNH from source

## ZHR packaging in 0.7.165

The regular GNH build has no ZHR engine build step. Players choose Patch for an on-demand download. See [optional engine build](../tools/gnh-lan/README.md) for engine maintenance.

## Windows prerequisites

Use Windows x64, Node.js 24.x (24.15.0 or later) LTS/npm, Git, Rust **1.90.0** with the
`x86_64-pc-windows-msvc` target, and Visual Studio 2022 Build Tools. Install
**Desktop development with C++**, MSVC x86/x64 tools, a Windows SDK and CMake
tools. WebView2 is needed to run the desktop UI. The installer can handle its
runtime installation according to Tauri's configured behavior.

Install Rust through the official rustup distribution. Use `rustup toolchain
install 1.90.0 --profile minimal` and `rustup target add
x86_64-pc-windows-msvc --toolchain 1.90.0`. The checked-in `rust-toolchain.toml`
selects that toolchain. Do not remove the Windows SDK or disable Windows security
to fix a compiler-cache error.

## TypeScript toolchain

The application compiler is `typescript` 7.0.2. The checks under `tools/` use the
separate classic API from `@typescript/typescript6`; the current public lockfile
pins it to 6.0.2. Keep the two packages and their lockfile together. `npm ci`
installs both, and `npm run check:typescript` verifies their roles before the
frontend build. See [toolchain notes](TYPESCRIPT_7_0_2_SL.md).

## Prepare pinned upstream inputs

From the repository root in PowerShell:

```powershell
powershell -NoProfile -File .\tools\prepare-windows-deps.ps1
```

This downloads and SHA-256 verifies the build-only Npcap SDK, official DOSBox
installer and exact DOSBox/SDL/SDL_net source archives. It extracts the payload
with 7-Zip, not by executing the downloaded installer. Install the full 7-Zip
program or pass `-SevenZipPath 'C:\Program Files\7-Zip\7z.exe'`.
The SDK is put in `vendor/npcap-sdk`; source archives in `third_party/sources`.
No Npcap driver is installed. `-SdkOnly` prepares just the link SDK.
An existing compatible SDK can be selected using `NPCAP_SDK_DIR`.

The dependency manifest pins upstream versions for repeatable builds; it is not
an automatic updater. Review version, source, hashes and license obligations
when changing it.

## Full installer or portable desktop

From `cmd.exe`, run **one command per line**:

```bat
build-installer_helper.bat
```

or:

```bat
build-portable_helper.bat
```

The scripts locate Visual Studio, install npm dependencies from lockfiles,
generate dependency notices, build all six native helpers, build Relay Host and
then build GNH for Windows x64 with locked Cargo dependencies. Both PCem shims
are compiled from C during the Rust build. Do not stage old EXEs to bypass a
missing native source project.

The installer is under `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis`.
The portable desktop folder is under `dist-release/GNH-portable`. Set `GNH_CI=1`
to suppress interactive pauses. Relay Host uses its own target directory even
when `CARGO_TARGET_DIR` is set for the desktop build.

`npm run build:screenmirror` builds/stages just the native helpers.
`npm run build:relay-host` builds/stages Relay Host after its npm dependencies
and pinned DOSBox payload have been prepared. The standalone Relay Host wrapper
uses this same build path; see its README.

## Checks

```sh
npm ci
npm run check:ci
npm run check:native-lan
npm --prefix relay-host ci
npm --prefix relay-host run build
npm --prefix relay-host/payload/pcem-relay ci
npm --prefix relay-host/payload/pcem-relay test
cargo test --manifest-path tools/core-checks/Cargo.toml --locked --lib --target x86_64-unknown-linux-gnu
```

`check:ci` includes the GitHub updater and five new co-op profile checks.
The updater checker uses `powershell.exe` on Windows or `pwsh` on Linux;
`GNH_POWERSHELL` can select an installed interpreter. Native route checks need
a host Rust compiler (`GNH_RUSTC` can select it) and run separately from the
current Linux workflow's frontend command. The source preparation passed 120
checks in that harness; see [Validation](VALIDATION.md).

The explicit Linux target is required for Linux core tests because `.cargo/config.toml`
selects the Windows desktop target. CMake can build the portable DSJ test targets
`dsj-video-tests` and `dsj-launcher-tests` on Linux. The other native applications
are Windows-specific.

## GitHub Actions

`ci.yml` runs source/frontend checks, the relay Node tests, Rust core tests and
DSJ tests on GitHub-hosted Linux. `windows-build.yml` is a manually started,
GitHub-hosted Windows installer build. It publishes an **unsigned workflow
artifact**, including notices, exact upstream source archives and checksums.
It does not publish a GitHub Release, submit signing requests or require secrets.

See [Code signing policy](../CODE_SIGNING.md) for the later multi-stage signing
integration. A frontend build or Linux regression run does not replace a
successful Windows workflow and an installed Windows smoke test.

## Build failures

Use `npm ci` instead of reusing another machine's `node_modules`. If Cargo reports
an unusable/missing crate after a toolchain or security change, retain the log,
check Windows Code Integrity events, and clean only the affected crate target
folder after resolving the underlying cause. `npm fund` is informational.
Dependency install scripts are declared for the pinned esbuild package; review
new install scripts instead of globally approving arbitrary packages.
