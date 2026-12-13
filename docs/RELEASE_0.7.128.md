> Historical source-release notes. Current source: [0.7.133](RELEASE_0.7.133.md); latest test status: [Validation](VALIDATION.md).

# Game Network Helper 0.7.128 (unsigned)

Fix Longbow 2's HOST-side UDP peer lifetime during long pauses. Previously,
120 seconds without game traffic could close the helper socket whose address
Longbow had stored for the other player. HOST could continue while JOIN stopped
receiving updates. The established native UDP 26210 peer now remains reserved
until the GNH room stops or resets.

- Preserve the same peer address for a HOST-first resume after an idle pause.
- Keep separate player sockets and release them when the room closes.
- Retain the existing expiry rules for other profiles and ports, including
  NFS Rivals' existing exception.
- Log `GNH LONGBOW2 UDP PEER RESERVED` when the HOST reservation is created.

Update both PCs and start a fresh game/room. Existing low-ping + TEST4 files
remain valid; applying Patch again is unnecessary. Please verify a pause longer
than three minutes and a second pause in the same room on Windows before
publishing a stable release.

Validation includes real local UDP sockets across simulated idle boundaries,
a regression check that fails with the previous expiry rule, frontend/source
checks and Windows x64 Rust metadata compilation. A live Windows game retest
and final installer build are still required. This release is unsigned.
