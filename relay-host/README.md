# www.siljo-planet.net : Relay Host

Optional GNH relay operator application, built as part of the Windows installer.
**Install Relay Host** is unchecked by default. This is a network relay host,
not an included commercial game's dedicated server.

The shared source preparation aligns product/version metadata with GNH; the
window title and runtime storage behavior are retained. Windows requests
administrator permission when launching the installed Relay Host.

Use **Prepare** to obtain required Python/Node runtimes and dependencies, inspect
firewall/UPnP preparation and start the service. Caddy is downloaded separately
through its UI and verified with the expected SHA-256. Configure your own domain,
ports and service settings before exposing a relay. Do not publish private
configuration or keys. Installed data is under `relay-host/data` alongside the
installed Relay Host, including downloaded runtimes and Caddy's managed files.

Build from the root using [BUILDING.md](../docs/BUILDING.md). After dependency
preparation, `npm run build:relay-host` builds the executable and stages the
payload under `src-tauri/windows/relay-host-bundle`. `Build-Portable.cmd` wraps
this same source build to produce a standalone distribution. Keep its notices
and upstream sources with the release.

The relay Node/Python sources and Caddy templates live in `payload/`. DOSBox
runtime files are fetched by the pinned dependency preparation script, not
committed as EXE/DLL files. See [THIRD_PARTY.md](../THIRD_PARTY.md) and
[PRIVACY.md](../PRIVACY.md). Use the GNH forum or Discord for support.
