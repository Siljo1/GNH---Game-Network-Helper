# Game Network Helper 0.7.148

## The House of the Dead 2

Experimental two-player private lobby for HOTD2RE 2.3. Use the same game build and GNH 0.7.148 on both PCs. Enable automatic launch of hotd2.exe on both sides.

1. In GNH, start HOST. In the game choose Online Private and host with a code.
2. On the other PC join the GNH room using the GNH room code.
3. In the game choose Join with Code. Enter the five digits displayed by the host game.
4. Check for HOTD2 PRIVATE MATCH and increasing H2NP counters during play.

Each GNH instance runs a local lobby on 127.0.0.1 UDP 27020. The lobby supplies a local game endpoint. The existing GNH UDP 27015 tunnel carries private matchmaking and gameplay. A separate public HOTD2 lobby or Python installation is unnecessary for this mode. Other game services such as updates are outside this tunnel.

Use a new GNH room and restart both games for a new session. Public listing and mid-game rejoin are unsupported. Custom launchers must pass --lobby 127.0.0.1:27020. Test on Windows before publishing.
