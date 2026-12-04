# GNH — SignPath application draft

Status: not submitted; provider approval and signing configuration are pending.
Prepared on 2026-12-04 from the public repository and release.

## Project links

| Purpose | Link |
| --- | --- |
| Name | Game Network Helper (GNH) |
| Owner | https://github.com/Siljo1 |
| Repository | https://github.com/Siljo1/GNH---Game-Network-Helper |
| Release | https://github.com/Siljo1/GNH---Game-Network-Helper/releases/tag/v0.7.120 |
| Successful Windows build | https://github.com/Siljo1/GNH---Game-Network-Helper/actions/runs/47388432445 |
| License | https://github.com/Siljo1/GNH---Game-Network-Helper/blob/main/LICENSE |
| Third-party components | https://github.com/Siljo1/GNH---Game-Network-Helper/blob/main/THIRD_PARTY.md |
| Code signing policy | https://github.com/Siljo1/GNH---Game-Network-Helper/blob/main/CODE_SIGNING.md |
| Privacy policy | https://github.com/Siljo1/GNH---Game-Network-Helper/blob/main/PRIVACY.md |
| Project home/support | https://www.siljo-planet.net/forum/game-network-helper-gnh.6 |

The published v0.7.120 release includes the unsigned installer and full artifact
ZIP. Its successful GitHub-hosted Windows build corresponds to commit
`360b9395ebb47b26957f1fa9b1454783e7492959`.

## Description to adapt for the form

Game Network Helper (GNH) is an MIT-licensed Windows desktop application that
helps players connect supported PC games using room codes. It prepares
game-specific local endpoints and supports direct P2P transport with relay
fallback, Direct IP UDP/TCP, IPXWrapper, DOSBox and PCem networking. The public
repository includes the optional Relay Host, all six C++ Screen Mirror helper
projects and the C source for both PCem shim architectures. Commercial game files
and mods are not included. Game-specific routing uses local proxies and, where
needed, scoped hooks in user-selected game processes.

The project is maintained by Siljo1 and has a public unsigned Windows release
built from source on GitHub-hosted runners. We seek signing for official owned
Windows artifacts. The maintainer will review and manually approve signing
requests. Upstream components retain their own licenses and identities. The
release artifact includes third-party notices and exact upstream source archives.

Repository and SignPath MFA requirements, team responsibilities, privacy policy
and proposed signing coverage are documented. Signing is not active and no
provider sponsorship is claimed. We will configure the provider-approved signing
stages after acceptance, including owned nested helper binaries, application,
installer and uninstaller.

## Before submitting

- Enable GitHub 2FA for Siljo1 and save recovery codes privately.
- Merge the prepared CODE_SIGNING.md and .github/CODEOWNERS updates.
- In the existing `protect main` ruleset, add the actual `source-checks` check
  under required status checks. The public ruleset inspected on 2026-12-04 had
  the rule enabled with an empty required-check list.
- Keep required approvals at zero while working alone; review external PRs
  manually and retain the pull-request history. This does not claim independent
  two-person review.
- Use https://signpath.org/apply and enter the maintainer's own real contact
  details. Do not invent a legal entity, team members or project age.
- Enable MFA for the SignPath account when it is provisioned. Do not commit any
  account credentials or service tokens.

The application page uses an embedded form; use its actual current fields.
The links and description above are prepared input, not a submitted application.
