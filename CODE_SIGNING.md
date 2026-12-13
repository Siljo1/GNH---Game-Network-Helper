# Code signing policy

## Current status

**The maintainer has submitted the SignPath Foundation application.**
Provider approval and signing integration are pending; no certificate or
sponsorship is claimed. Signing is not active in this source snapshot. The
Windows workflow produces clearly labelled unsigned artifacts and does not
submit signing requests. Application submission is not approval.

## Project responsibilities

GNH is currently maintained by **[Siljo1](https://github.com/Siljo1)**.

| Responsibility | GitHub account |
| --- | --- |
| Maintainer and committer | [Siljo1](https://github.com/Siljo1) |
| Reviewer of external contributions | [Siljo1](https://github.com/Siljo1) |
| Release and future signing approver | [Siljo1](https://github.com/Siljo1) |

This is a single-maintainer project; no independent second reviewer is claimed.
External contributions are reviewed by the maintainer before merging. When
signing is enabled, each signing request requires manual approval by Siljo1.
All accounts with repository or signing access must use MFA. This policy states
the requirement; it does not assert that provider onboarding is complete.

Official signing requests must originate from reviewed commits built on
GitHub-hosted runners and stored as GitHub workflow artifacts. Signing requires
manual approval by an authorized maintainer. Private credentials are stored in
the provider and scoped GitHub Secrets, never checked into source or supplied to
untrusted pull-request builds. Do not use `pull_request_target` to build PR code
with signing credentials.

## Signing coverage

GNH-owned EXE/DLL files must use product name **Game Network Helper** and the same
GNH product version for a release. This includes the six native helpers, both
PCem shims and Relay Host. Native protocol versions remain unchanged.

A complete signed release requires several stages: build native helpers and
shims, sign those owned files before embedding; build/sign Relay Host before
packaging it; build/sign the desktop executable; then create/sign the installer
and its uninstaller with provider-approved integration. Rebuilding or changing a
signed file invalidates its signature. An outer installer signature alone does
not sign its embedded files.

The example under `docs/examples/` submits a single owned desktop executable;
it is intentionally not an automatic multi-stage NSIS signing implementation.
Configure the remaining stages with the provider after approval. Keep the active
unsigned workflow available for ordinary validation.

Do not sign upstream DOSBox, SDL, SDL_net, Npcap, Node.js, Python, Caddy, game files
or mod binaries under the GNH project identity. Preserve upstream signatures and
licenses. These services/downloads have independent provenance.

## After provider approval

Only after approval, replace this pending status with the actual provider and
policy, link real team accounts, and add the provider's required attribution:
“Free code signing provided by SignPath.io, certificate by SignPath Foundation”.
Keep a **Code signing policy** link on the project home and release pages.

Code signing does not sign Rust compiler proc-macros during compilation or
third-party game/mod DLLs loaded by a game. Windows Smart App Control and
SmartScreen make separate decisions; this package does not disable them or
promise every warning will disappear.

See [privacy policy](PRIVACY.md), [application instructions](docs/SIGNPATH_APPLICATION.md),
[SignPath conditions](https://signpath.org/terms) and
[GitHub integration](https://docs.signpath.io/trusted-build-systems/github).
