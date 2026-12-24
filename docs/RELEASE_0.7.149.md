# Game Network Helper 0.7.149

## Changes since 0.7.145

- Add Silent Hill, Jazzpunk: Director's Cut, Mega Man X and The House of the Dead 2 with forum guides.
- Give Silent Hill a separate GNH entry in the LAN list.
- Support HOTD2RE private codes and split large H2NP packets for transport. Update both PCs to 0.7.149.
- Improve direct path recovery and traffic diagnostics for two-player DOSBox sessions. Update both peers for NullModem.
- Update jsdom to 31.3.0 for development. Use Node.js 24.15 or newer in the 24.x line for builds.

## The House of the Dead 2

Two-player private lobby for HOTD2RE 2.3. Use the same game build and GNH 0.7.149 on both PCs. Enable automatic launch of hotd2.exe on both sides.

1. In GNH, start HOST. In the game choose Online Private and host with a code.
2. On the other PC join the GNH room using the GNH room code.
3. In the game choose Join with Code. Enter the five digits displayed by the host game.
4. Check for HOTD2 PRIVATE MATCH and increasing H2NP counters during play.

Each GNH instance runs a local lobby on 127.0.0.1 UDP 27020. The lobby supplies a local game endpoint. The existing GNH UDP 27015 tunnel carries private matchmaking and gameplay. A separate public HOTD2 lobby or Python installation is unnecessary for this mode. Other game services such as updates are outside this tunnel.

Use a new GNH room and restart both games for a new session. Public listing and mid-game rejoin are unsupported. Custom launchers must pass --lobby 127.0.0.1:27020.
