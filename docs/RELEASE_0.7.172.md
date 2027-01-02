# Game Network Helper 0.7.172

## Changes since 0.7.165

- Add missing GTA Connected server resources and XML presets for GTA III, Vice City, San Andreas and GTA IV with **Add server files**. Existing files are kept.
- Use IPXWrapper for retail Re-Volt and TOCA 2 Touring Cars. Update IPX room matching and keep RVGL separate.
- Launch Red Alert 3 with RA3.exe and link to RedAlert3World. Update TurboRivals version selection and keep its launcher and server at standard user privileges.
- Separate **Add to host** from firewall repair for NFS Underground and Rivals. Show the exact Windows hosts mapping before the user approves it.
- Wait up to 90 seconds for an OpenRCT2 park, handle individual refused connections in Rivals, and update OpenClonk connection handling.
- Update Dark Colony drive letters after ISO mounting. Add dedicated arena defaults for The Wheel of Time and show F10/F11 in the THUG2 co-op instructions.
- Split the 262-profile catalog into a cacheable JavaScript module and load Minecraft options on demand.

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

See [validation coverage](VALIDATION.md) for the scope of the checks.
