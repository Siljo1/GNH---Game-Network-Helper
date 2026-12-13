> Historical source-release notes. Current source: [0.7.133](RELEASE_0.7.133.md); latest test status: [Validation](VALIDATION.md).

# Game Network Helper 0.7.131

GitHub Release downloads now work with the built-in updater. Earlier clients refused every HTTP redirect, including GitHub's normal redirect from the release link to its asset server. The updater now follows up to five redirects, validates each destination, rejects HTTPS downgrades and redirect loops, and removes incomplete downloads. Installer SHA-256 and NSIS validation still run before installation.

Downloads continue to come from GitHub Releases. The website and its existing manifest publishing process do not need a change.

Clients affected by the previous downloader need to install 0.7.131 manually once after it is published. Installing the existing 0.7.130 release does not repair that downloader.

At the maintainer's request, the catalog now marks all 238 game profiles as **tested**, including their listed hosting modes. This is a catalog classification update; game paths, ports, launch arguments and networking settings are unchanged. The five emulator profiles retain their previous classification.

The TypeScript 7 compiler and separate TypeScript 6 tooling API are retained. The public package also retains the dependency versions currently on the GitHub main branch.

Validation includes the complete source CI command, local frontend build, real binary downloads through GitHub redirects with a matching SHA-256, and controlled updater tests for redirect status codes, redirect limits, loops, invalid destinations, incomplete transfers and paths containing spaces or brackets. The updater checker also supports Windows PowerShell; run `npm run check:updater` on Windows to verify that interpreter. The current workflow coverage is documented in [BUILDING.md](BUILDING.md). A Windows installer was not built in the preparation environment.

Slovenian publishing and installation instructions: [UPDATER_0.7.131_SL.md](UPDATER_0.7.131_SL.md).
