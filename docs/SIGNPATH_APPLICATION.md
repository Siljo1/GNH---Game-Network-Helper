# SignPath application preparation

The maintainer has submitted the application; provider approval and signing
integration are pending. Keep this description and the [project links](SIGNPATH_APPLICATION_READY.md)
for follow-up information requested by SignPath. This is not a claim that GNH
has been accepted. Read the
[current conditions](https://signpath.org/terms) and
[application page](https://signpath.org/apply) before submitting.

## Ready-to-adapt project description

> Game Network Helper (GNH) is a Windows desktop application that helps players
> connect supported games using room codes. It prepares game-specific local
> endpoints and supports direct P2P transport with relay fallback, Direct IP
> UDP/TCP, IPXWrapper, DOSBox and PCem networking. The repository also contains
> the optional Relay Host, six C++ Screen Mirror helper projects and the C source
> for both PCem shim architectures. Commercial game files are not included.
> The project is maintained by Siljo, with user guides and support at
> https://www.siljo-planet.net/forum/game-network-helper-gnh.6.
> GNH-owned source is MIT licensed; third-party components keep their licenses.
> Windows builds are produced from source on GitHub-hosted runners. We seek
> signing for official owned Windows release artifacts, with manual maintainer
> approval and consistent product/version metadata.

## Information to supply

| Field | Fill with |
| --- | --- |
| Repository | Your actual public GitHub repository URL |
| Release/download page | A tested public release from that repository |
| Home/support | The GNH forum and your repository README |
| License | URL to the repository LICENSE and THIRD_PARTY.md |
| Code signing policy | URL to CODE_SIGNING.md |
| Privacy policy | URL to PRIVACY.md |
| Team | Real maintainer/reviewer/approver accounts and contact information |
| Build evidence | Successful GitHub-hosted Windows workflow run |

Enable MFA, identify roles and review release/build permissions before submitting.
The provider decides eligibility and may ask about runtime networking, game hooks,
upstream binaries and existing project reputation. Describe them accurately.

After approval, configure project-specific SignPath identifiers, scoped tokens,
artifact metadata restrictions and manual approvers. The sample action uses the
current v3 action and a GitHub-uploaded ZIP artifact. Do not enable signing on
untrusted PR code. Do not sign third-party binaries as GNH-owned work.

The provided example signs one owned app. A complete release requires signing
owned nested binaries before they are embedded, plus the final installer and
uninstaller. Agree that integration with SignPath rather than assuming an outer
NSIS signature covers everything. Publish required provider attribution only
after acceptance. See [Code signing policy](../CODE_SIGNING.md).
