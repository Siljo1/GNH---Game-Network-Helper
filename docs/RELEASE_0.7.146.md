# Game Network Helper 0.7.146

## Multiplayer in 0.7.146

Use GNH 0.7.146 on both PCs. Start Host first and join its room code from the second PC. Install matching game and mod versions. For LAN games, test on separate networks so a native LAN session cannot mask a tunnel failure.

- **Silent Hill** — Start Silent Hill United from the launcher. Host a LAN room. On JOIN select the forwarded room in the LAN list. GNH reads the gameplay port from the room announcement. Test with two players on separate networks. [Silent Hill United](https://github.com/Depmify/Silent-Hill-United-Public) · [Guide](https://www.siljo-planet.net/thread/guide-silent-hill.973)
- **Jazzpunk: Director's Cut** — Install the same co-op mod on both PCs. Host a multiplayer session, then join by IP using 127.0.0.1 and TCP port 27960. [Jazzpunk Co-op](https://github.com/KonnektorHUN1/jazzpunk-coop) · [Guide](https://www.siljo-planet.net/thread/guide-jazzpunk-director-s-cut.971)
- **Mega Man X** — Host a co-op room on UDP 7777 and choose the forwarded room in the LAN list. GNH forwards announcements on UDP 48777 and rewrites the join address to 127.0.0.1:7777. [MegaManXSNESRecomp](https://github.com/mstan/MegaManXSNESRecomp) · [Guide](https://www.siljo-planet.net/thread/guide-mega-man-x.972)
- **The House of the Dead 2** — Use matching hotd2-re builds. Host on UDP 27015. Join via 127.0.0.1 and use 27015 if a port is requested. [hotd2-re](https://github.com/GitFist/hotd2-re) · [Guide](https://www.siljo-planet.net/thread/guide-the-house-of-the-dead-2.974)

## DOSBox

IPX and NullModem try P2P first. After five seconds without a direct connection, the helper can use the relay. Two-player sessions retry P2P after three seconds of stable connectivity. Larger IPX rooms keep the fallback for the rest of the session. Both NullModem players must use the new helper because the serial tunnel now uses ordered records and acknowledgements.

Read DOSBOX FLOW every ten seconds and at shutdown. TX/RX totals count game records, with retransmissions counted on send. Direct RTT measures the two helpers. Relay setup measures initial registration or connection time. NullModem also measures the selected channel round trip. None of these measures game engine processing.

The included relay manager uses DOSBox.exe for IPX. Standalone operators must provide DOSBox.exe and IPXServer.conf via the room configuration or SILJO_DOSBOX_EXE and SILJO_DOSBOX_CONF. Existing remote servers are updated separately. Screen Mirror and Windows IPXWrapper are unchanged.

## Build dependencies

Require Vite 6.4.6 or later within v6 for Relay Host. The main app stays on Vite 8.4.2.

## Cruis'n USA

Use the same HD mod on both PCs and enable game auto-launch. Start Host in GNH and wait for Player 1 to be ready. Player 2 joins the room in GNH. Head to Head starts automatically via TCP 47630. No IP entry or separate BAT file is needed. [Forum guide](https://www.siljo-planet.net/thread/guide-cruis-n-usa.958).

## Borderlands LAN co-op

Four new profiles cover [Borderlands (Classic)](https://www.siljo-planet.net/thread/guide-borderlands.955), [Borderlands 2](https://www.siljo-planet.net/thread/guide-borderlands-2.956), [Borderlands 3](https://www.siljo-planet.net/thread/guide-borderlands-3.957) and [Borderlands - The Pre-Sequel](https://www.siljo-planet.net/thread/guide-borderlands-the-pre-sequel.954). Use matching game builds on both PCs and let GNH launch both games. Choose LAN in the game. The HOST starts a session and the JOIN player refreshes the LAN browser.

The Borderlands (Classic) profile targets the original `Borderlands.exe`. The Steam button links to Game of the Year Enhanced. Compatibility with that edition still needs a separate test.

GNH forwards the LAN search on UDP 14001 through a local collector on 127.0.0.1:40140. Matched replies point to localhost. Gameplay uses UDP 7777. Borderlands 3 also uses UDP 8675 during connection. The profiles leave game files and gameplay packets unchanged. Check both players' UDP 7777 counters and confirm that both characters can interact in the same game.

## Catalog and help

Use **Help / Forum** to open the guide for the selected Borderlands game. The catalog now shows shorter titles for 16 games and accepts previous titles when joining older rooms. Custom room names, game paths and network settings are preserved.

New buttons open mods and tools for Captain Claw, Guns, Gore & Cannoli 2, five Need for Speed games, both No One Lives Forever games and Quake III Arena. The 0 A.D. button now reads **Project**. Diablo First Person keeps its own mod button. Minecraft Java Edition keeps its server controls without the download button. Half-Life profiles keep the engine link and executable path.

## Windows launch status

GNH now waits for the elevated launcher to confirm the game process after a UAC prompt. A delayed confirmation could previously trigger a false **Bridge error** during Borderlands 3 startup. If the launcher connection closes before confirmation, the log asks you to check the game window. Windows approval and actual launch errors still work as before.

## IPXWrapper

Windows IPXWrapper games use native UDP 54792. GNH automatically tries a direct path and keeps UDPHub available. Both players should use 0.7.146. GNH follows Windows routing automatically. Path RTT now shows recent two-player measurements over either path. Relay latency, jitter and direct negotiation counters appear in the log. See the [guide](USER_GUIDE.md#ipxwrapper-diagnostics) and [test scope](VALIDATION.md).
