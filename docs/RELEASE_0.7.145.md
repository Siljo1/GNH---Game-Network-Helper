# Game Network Helper 0.7.145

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

Windows IPXWrapper games use native UDP 54792. GNH automatically tries a direct path and keeps UDPHub available. Both players should use 0.7.145. GNH follows Windows routing automatically. Path RTT now shows recent two-player measurements over either path. Relay latency, jitter and direct negotiation counters appear in the log. See the [guide](USER_GUIDE.md#ipxwrapper-diagnostics) and [test scope](VALIDATION.md).
