# Game Network Helper 0.7.134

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

GNH now refreshes the public UDP endpoint while waiting for a direct connection. During a switch to UDPHub, the proxy can forward queued packets over the existing fallback socket. For two players it also retries a failed local direct send through that socket. A failed send to one member of a larger group does not trigger a broadcast to everyone.

The **Path** display keeps its IPX status when signaling events arrive. **Path RTT** shows a recent direct round trip for two peers. A dash means that no such sample is available. The ten-second `IPXWRAPPER FLOW` log separates direct traffic and relay traffic. The final line contains session totals. The room server and relay protocol stay compatible with the existing deployment.

See [validation and test scope](VALIDATION.md) and [Slovenian instructions](BORDERLANDS_IPX_0.7.134_SL.md).
