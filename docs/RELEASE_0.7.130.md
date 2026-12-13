> Historical source-release notes. Current source: [0.7.133](RELEASE_0.7.133.md); latest test status: [Validation](VALIDATION.md).

# Game Network Helper 0.7.130 (unsigned)

- Added **Subnautica**, using the supplied Nitrox Launcher path and native
  UDP 11000. HOST starts the server/world in Nitrox; players join by localhost IP.
- Added **The Long Dark**, using Sky Co-op Reborn and native UDP 37855.
  HOST creates/loads the world through the mod menu; JOIN enters 127.0.0.1:37855.
- Added Steam, PCGamingWiki and mod links, supplied thumbnails, role guidance
  and per-game UDP payload counters. The Long Dark also has a MelonLoader link.
- Both new profiles remain **alpha** until shared gameplay through GNH is tested.
- **Stardew Valley is now tested**, following maintainer-confirmed shared play
  and matching HOST/JOIN game-payload counters from GNH 0.7.129.
- Existing Longbow 2 patches and pause handling are preserved.

[Setup and test instructions in Slovenian](SURVIVAL_COOP_0.7.130_SL.md)

Game/mod files are installed separately. Builds remain unsigned until code
signing has been approved and configured.
