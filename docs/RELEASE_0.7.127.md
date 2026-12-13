> Historical source-release notes. Current source: [0.7.133](RELEASE_0.7.133.md); latest test status: [Validation](VALIDATION.md).

# Game Network Helper 0.7.127 (unsigned)

GNH 0.7.127 brings the tested Longbow 2 patch combination into one manual
**Patch** action and includes the game additions since 0.7.120.

- Add Jane's Longbow 2 with TCP lobby and UDP flight routing through GNH.
- Combine the low-ping changes and the tested 16 Hz FLIGHT3 player updates.
  Original, low-ping-only, TEST4-only and combined supported files are detected;
  repeat clicks verify already installed changes. Earlier backups are preserved.
- Keep native TCP/UDP 26210 separate from local helper port 40000; preserve UDP
  flight after the TCP lobby closes. Add flight UDP payload counters and
  distinguish TCP delivery RTT from stale native menu ping values.
- Include Penumbra: Overture, Thief II: The Metal Age, Gothic and Gothic II,
  with independent profiles, paths and their direct Help / Forum links.
- Preserve the Relay Host TypeScript CSS declaration fix already merged on main.

For Longbow 2, stop the room and close the game before clicking **Patch** on
both PCs. Install compatible game files and Longbow2x64 separately. Local
two-player shared-cockpit play is confirmed for the tested combination; remote
networks and other game builds require their own test.

This release is unsigned. Code signing is not configured in the published
workflow. Game files and the Longbow2x64 runtime are not included.

Maintainer: use tag `v0.7.127`, target `main`, and title
`Game Network Helper 0.7.127 (unsigned)`. Attach the Windows installer and the
complete distribution notices/sources/checksums from the successful
**Windows build (unsigned)** artifact. Publish after the Windows smoke test.
