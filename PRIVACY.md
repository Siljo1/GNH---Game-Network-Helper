# Privacy policy

This policy describes the supplied GNH desktop and optional Relay Host source.
It is not a policy for third-party games or hosting providers.

## Network activity

GNH loads the relay directory from the Siljo Planet service at startup. When
enabled in settings, it also checks the configured update manifest. Game cards
may request artwork from Siljo Planet. These requests expose ordinary connection
information such as your public IP, requested URL and request time to that server.
They are not a claim that the app is completely offline before Host/Join.

After you confirm Patch for Zero Hour Remastered, GNH requests missing files
over HTTPS from www.siljo-planet.net. Requests use fixed filenames. File
checksums and your game path stay on your computer. Reusing verified files
does not contact the download server for the patch.

Creating or joining a room connects to the selected relay/rendezvous service.
That service receives room identifiers, profile/role and connection metadata.
Public room information can be visible in the room list. Chat messages go to
participants through the room service. Do not send sensitive information in chat.
Peer connection establishment exchanges address/port candidates; peers and relays
can see the IP addresses needed for the connection.

Actual game traffic is handled by the selected transport. Direct connections
send it to the peer; fallback sends it through the relay. The application does
not promise end-to-end encryption for game payloads. Treat a relay operator as a
party involved in forwarding that traffic. Game/mod services can make additional
connections independently of GNH.

Opening help, store, project and support links opens third-party pages in your
browser. Official installer updates download from GitHub Releases and its
asset-delivery servers; those services receive ordinary connection/request
metadata. The update manifest can remain on the Siljo Planet service. Optional
runtime downloads contact their relevant upstream services or configured sources. Minecraft account/administrator lookup can contact Mojang's
account services when requested. Their own policies apply.

## Local files

GNH saves paths, launch arguments and HOST/JOIN choices in its local config.
Session logging writes `gnh.log` beside GNH when enabled; it starts a new log at
application startup. Logs can contain local paths, IPs, room codes, nicknames,
process identifiers and game/network diagnostics. Review them before sharing.
Relay Host keeps its configuration, downloaded runtimes, generated files and logs
in its local data folder. Locally entered settings are not automatically uploaded
as a configuration backup.

## Choices and removal

You can disable startup update checking and session logging in settings. Selecting
a different relay changes the operator involved in room traffic. Close the room
or app to stop its active player tunnels. Relay Host preparation and running a
public relay are optional actions. Firewall/UPnP preparation and privileged game
launching are described in the UI and can require Windows permission.

Use the Windows uninstaller to remove an installed build. Review retained local
data separately before deleting it; it can contain your saved server state.
The project does not define retention periods for independently operated relays,
upstream services or games. Contact their operators for those policies.

## Optional local file changes

**Add to host** changes name resolution for all users on the computer after
approval. The redirect persists after GNH closes. **Add server files** copies
bundled GTA Connected resources into the chosen server directory. Review the
XML settings and scripts before starting a server. Selecting a Dark Colony ISO
lets GNH update the two drive-letter files next to the game.
