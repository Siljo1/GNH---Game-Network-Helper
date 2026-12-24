# Game Network Helper 0.7.147

Use the same build on both computers. This update changes two profiles. Existing game files and settings stay in place.

- **Silent Hill United** — Host a LAN room for two players. On JOIN select the entry beginning with GNH. The native LAN entry can bypass the helper. The bridge maps a separate lobby ID back to the original on HOST and preserves the gameplay session ID. Check both GAME UDP FLOW counters during play.
- **The House of the Dead 2** — Start the host through GNH and wait for the game before joining. Launch hotd2.exe from GNH on both PCs. Direct mode uses UDP 27015. Skip the game's online code menu. Custom launchers retain manual configuration.

Verify both profiles in a live Windows session. A P2P status alone only indicates transport readiness.
