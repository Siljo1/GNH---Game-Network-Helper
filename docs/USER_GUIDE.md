# Using GNH 0.7.172

## Before playing

Install the same compatible game/version/mod on each computer. Select its GNH
profile and choose the executable once; paths are remembered per game. Read its
Help / Forum guide for version requirements, hosting menus and local endpoint.
A game supporting LAN does not automatically make every version compatible.
The [catalog](SUPPORTED_GAMES.md) lists the current profiles, mod/engine links
and individual guides. Install the compatible mod and any loader it requires
on both PCs before starting the game.

## Host and Join

HOST creates a room and hosts inside the game, or starts a supported dedicated
server. Share the displayed room code. JOIN enters it; GNH selects the room's
profile and hosting mode. Follow the address/port displayed for that profile.
Some games join in their own menus and deliberately have no connect argument.

HOST/JOIN launch arguments and dedicated choices are independent. Changing a
JOIN setting does not overwrite HOST arguments. Select a saved server argument
preset or use **+**, **Save** and **Remove** to manage per-game presets.

## Borderlands LAN

On both PCs enable the game launch option and choose matching editions. The
**Borderlands (Classic)** profile uses the original `Borderlands.exe`. Its Steam link opens the
Enhanced edition. Use the same game build and DLC on both PCs.

1. HOST creates a GNH room and starts the campaign in LAN mode.
2. JOIN enters the GNH code and clicks **Join**. Let GNH launch the game.
3. Choose LAN, refresh the game browser and select the host.
4. Check for matching in-game actions and two-way `GNH UDP FLOW` on port 7777.

Use **Help / Forum** on the game card for instructions specific to the selected game.

LAN searches use UDP 14001. GNH handles them on a private collector at
127.0.0.1:40140. Leave it on loopback. Borderlands 3 also uses UDP 8675 when
joining. An empty browser calls for checking `GNH LOBBY ROUTE` and UDP 14001
on both PCs. A visible lobby alone only confirms discovery.

## Six additional profiles

## Game setup

Install 0.7.172 on both PCs and use matching games and mods.

### GTA Connected

Close the server. Select a GTA Connected profile and check the path to Server.exe.
The default directory is `D:\Games\Grand Theft Auto Connected\Server`.
Choose **Add server files** and confirm the folder. The action installs up to 27
files locally. It skips existing files, including customized scripts and XML.
The GTA Connected server executable is a separate installation.

| Profile | Default server arguments |
|---|---|
| GTA III | `-config "server-gta3.xml"` |
| Vice City | `-config "server-vc.xml"` |
| San Andreas | `-config "server-sa.xml"` |
| GTA IV | `-config "server-iv.xml"` |

### Need for Speed

**Add to host** asks for Windows approval to add a persistent, computer-wide
redirect. Underground uses `127.0.0.1 ps2nfs04.ea.com`. Rivals uses
`127.0.0.1 gosredirector.ea.com` inside the TurboRivals block.
The helper backs up the hosts file before adding a mapping. Conflicting
addresses stop the change. To undo it, remove only the added line or
TurboRivals block from the Windows hosts file. Keep TurboRivals and GNH
running as a standard user.

### Other games

- **Re-Volt and TOCA 2** — Select Windows IPXWrapper. Use the retail version of Re-Volt with IPX support. RVGL retains its own UDP profile.
- **Red Alert 3** — Select `RA3.exe`, start the room and use Network in the game.
- **The Wheel of Time** — For a dedicated game select `System\WoT.exe` and use `Arena_01.wot -server`. Leave ordinary HOST and JOIN game arguments empty.
- **Tony Hawk's Underground 2** — Press F10 on HOST to start co-op and F11 on JOIN to enter it.
- **Dark Colony** — Select the ISO. GNH updates the drive letter in `hbnfufl.a01` and `hbnfufl.a02` beside the game executable, keeping the first backups as `.gnh.bak`.
- **OpenRCT2** — Start the park on HOST. If the client closes while waiting, reconnect once the server is ready.

For Zero Hour Remastered use the [two-player setup](RELEASE_0.7.165.md) and keep the original game selected. The optional LAN build and license are downloaded only when missing. A different file at the same path will stop installation. To remove the LAN build, close GNH and the game and remove only GNH-LAN64.exe and GNH-LAN64-LICENSE.md from GameData.

## Multiplayer in 0.7.172

Use GNH 0.7.172 on both PCs. Start Host first and join its room code from the second PC. Install matching game and mod versions. For LAN games, test on separate networks so a native LAN session cannot mask a tunnel failure.

- **Silent Hill** — Start Silent Hill United from the launcher. Host a LAN room. On JOIN select the GNH entry in the LAN list. Skip the native LAN copy. GNH reads the gameplay port from the room announcement. Test with two players on separate networks. [Silent Hill United](https://github.com/Depmify/Silent-Hill-United-Public) · [Guide](https://www.siljo-planet.net/thread/guide-silent-hill.973)
- **Jazzpunk: Director's Cut** — Install the same co-op mod on both PCs. Host a multiplayer session, then join by IP using 127.0.0.1 and TCP port 27960. [Jazzpunk Co-op](https://github.com/KonnektorHUN1/jazzpunk-coop) · [Guide](https://www.siljo-planet.net/thread/guide-jazzpunk-director-s-cut.971)
- **Mega Man X** — Host a co-op room on UDP 7777 and choose the forwarded room in the LAN list. GNH forwards announcements on UDP 48777 and rewrites the join address to 127.0.0.1:7777. [MegaManXSNESRecomp](https://github.com/mstan/MegaManXSNESRecomp) · [Guide](https://www.siljo-planet.net/thread/guide-mega-man-x.972)
- **The House of the Dead 2** — Use matching hotd2-re builds. Launch hotd2.exe through GNH on both PCs. Choose Online Private. Host with Code, then Join with Code using the five digits shown in the game. Use the GNH room code only in GNH. [hotd2-re](https://github.com/GitFist/hotd2-re) · [Guide](https://www.siljo-planet.net/thread/guide-the-house-of-the-dead-2.974)

## DOSBox

IPX and NullModem try P2P first. After five seconds without a direct connection, the helper can use the relay. Two-player sessions retry P2P after three seconds of stable connectivity. Larger IPX rooms keep the fallback for the rest of the session. Both NullModem players must use the new helper because the serial tunnel now uses ordered records and acknowledgements.

Read DOSBOX FLOW every ten seconds and at shutdown. TX/RX totals count game records, with retransmissions counted on send. Direct RTT measures the two helpers. Relay setup measures initial registration or connection time. NullModem also measures the selected channel round trip. None of these measures game engine processing.

The included relay manager uses DOSBox.exe for IPX. Standalone operators must provide DOSBox.exe and IPXServer.conf via the room configuration or SILJO_DOSBOX_EXE and SILJO_DOSBOX_CONF. Existing remote servers are updated separately. Screen Mirror and Windows IPXWrapper are unchanged.

## Cruis'n USA

Use the same HD mod on both PCs and enable game auto-launch. Start Host in GNH and wait for Player 1 to be ready. Player 2 joins the room in GNH. Head to Head starts automatically via TCP 47630. No IP entry or separate BAT file is needed. [Forum guide](https://www.siljo-planet.net/thread/guide-cruis-n-usa.958).

## IPXWrapper diagnostics

After both players join, play for at least one minute. Compare the same
`IPXWRAPPER FLOW [10s]` samples on each PC. The two values under each route
are completed local sends and packets delivered to the game. For example,
`direct TX/RX=56/60 relay TX/RX=0/0` shows direct game traffic during that
interval. The final line includes the initial connection period. A relay
address in the room settings alone cannot identify the data path.

Windows selects the network route automatically. If discovery fails with both Ethernet and Wi-Fi active, try a single network connection before starting the game.

**Path RTT** shows a recent two-player helper round trip. On UDPHub the helpers exchange separate, rate-limited markers once a second. A dash means no fresh sample. The log shows the mean absolute difference between consecutive RTT samples in a 12-second window as jitter. An expired probe did not get a matched reply in one second. These probes exclude game processing and do not enter FLOW. IPXWRAPPER P2P logs outgoing greetings, local send errors, incoming greetings and acknowledgements. Send the two
players’ PATH and FLOW lines and the time of the slowdown when reporting lag.

## Recent co-op profiles

| Profile | Native game transport | JOIN endpoint in the game/mod |
| --- | --- | --- |
| Diablo First Person | TCP 6112 | TCP/IP, `127.0.0.1:6112` |
| THUG2 Story Co-op | UDP 5153 + TCP 5154 | `coop.ini`: `host_address=127.0.0.1`, `port=5153`; F11 |
| Penumbra: Black Plague / Requiem | UDP 7790 | Manual IP join, `127.0.0.1:7790` |
| Gothic 3 / G3 Together | UDP 34567 | `g3together.ini`: client role, address `127.0.0.1`, port 34567 |
| Subnautica / Nitrox | UDP 11000 | Multiplayer server, `127.0.0.1:11000` |
| The Long Dark / Sky Co-op | UDP 37855 | Mod Join menu, `127.0.0.1:37855` |
| Stardew Valley | UDP 24642 | Co-op → Join LAN Game, `127.0.0.1` |

For THUG2, open the GNH room first. HOST presses the mod's default **F10** and
starts Story Mode; JOIN presses **F11** from the main menu. The ordinary LAN
browser can connect directly on a shared LAN and is not the tested GNH co-op
procedure. Both UDP 5153 and TCP 5154 must be forwarded by the selected profile.
See [the five-game setup guide](COOP_GAMES_0.7.132_SL.md).

Longbow 2 retains its manual **Patch** action and separate TCP/UDP routing.
See [Patch instructions](LONGBOW2_0.7.127_SL.md) and
[long-pause handling](LONGBOW2_0.7.128_SL.md).

## Application updates

Official installers are downloaded from [GitHub Releases](https://github.com/Siljo1/GNH---Game-Network-Helper/releases/latest).
GNH checks the configured update manifest; that manifest can remain on the
existing Siljo Planet service. Clients up to 0.7.130 affected by GitHub redirect
errors need one manual installation of a published 0.7.131-or-newer build.
The repair is included in 0.7.133. See [updater instructions](UPDATER_0.7.131_SL.md).

## Dedicated server options

A compatible server executable/launcher must be installed separately. Set its
path and complete launch arguments, including any needed config/map options.
For Minecraft Java, use the server options editor and a compatible Java runtime;
heap options alone are not a complete `java -jar ...` command. Accept Minecraft's
EULA yourself when required. Game servers may require additional game/mod data.
This repository contains GNH and optional Relay Host; it does not include the
separate GNH Dedicated Host application or its fixed-code service package.

## Transport and diagnostics

`DIRECT P2P ACTIVE` means a transport path exists. Payload counters and
bidirectional traffic messages show game data crossing the helper. Session
admission and successful play are additional observations. A log does not by
itself prove the absence of every other native LAN or external game connection.

Testing on the same LAN can exercise the GNH transport. When diagnosing a bypass,
keep both logs and note the endpoint actually entered in the game. Do not use
"room visible" alone as proof of a playable tunneled session.

When enabled, `gnh.log` is written next to GNH and replaced at the next startup.
Copy it before reopening. Include both roles and the exact error in bug reports,
with private information removed. See [PRIVACY.md](../PRIVACY.md).

## Optional Relay Host

The installer offers **Install Relay Host**, unchecked by default. It runs a relay
service, not a game's dedicated server. Prepare its data/runtimes, inspect the
firewall/UPnP information and start it only if you intend to operate that service.
Its Caddy download is separate and hash-checked. Installed data belongs under
`relay-host/data`. Read [Relay Host instructions](../relay-host/README.md).
