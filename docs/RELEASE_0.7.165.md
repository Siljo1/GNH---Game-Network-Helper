# Game Network Helper 0.7.165

Update both PCs together. This update adds six profiles since 0.7.149. All 263 game and emulator profiles carry the maintainer's TESTED catalog label. Test coverage varies by title and connection type.

## Zero Hour Remastered

On each PC select the original `GameData\ZeroHourRemastered64.exe` (x64 build `2026.12.6-dev+4793112ec`). Click **Patch** and confirm. GNH downloads missing files from www.siljo-planet.net, checks sizes and SHA-256, then places the LAN executable and its license next to the original. The total is about 30 MB. Use a writable game folder. A matching installation from 0.7.164 works without another download. Move conflicting files aside before retrying.

Leave automatic launch enabled. HOST creates a GNH room and JOIN enters its code. Both players open **Multiplayer > Network**. HOST creates the in-game room and JOIN selects it in the LAN list. Use distinct player names and matching maps. GNH carries lobby traffic on UDP 8086 and gameplay on UDP 8088. The game uses loopback addresses on both PCs. No extra network adapter or driver is needed.

## Five more profiles

| Profile | Setup |
| --- | --- |
| Red Alert 3 | Use matching RA3Coop.exe 1.9 or RA3.exe 1.12. Launch from GNH and use Network. |
| Dungeon Keeper II – OpenKeeper | Select OpenKeeper.bat and click Patch → EXE on both PCs. HOST uses Continue and start. Join the GNH code, then use 127.0.0.1 port 7575 in game. |
| Midnight Club Los Angeles | Start larecomp_relay_server.exe on HOST. Both players use 127.0.0.1 port 31000 and System Link. |
| Soldat | Start starter.exe on HOST with UDP 23073. JOIN enters 127.0.0.1 port 40000. |
| OpenSoldat | Start opensoldatserver.exe on HOST. JOIN uses Direct IP with 127.0.0.1 port 23073. |

## Other changes since 0.7.149

G-Force supports the co-op DLL and INI setup. Midtown Madness 2 links to MM2Hook and Porsche Unleashed links to SilentPatch. Further changes cover Diablo First Person chat, Kingpin map selection, Cruis'n USA retries, game-specific routing and room startup.

## Validation

Paired logs from 0.7.164 show Zero Hour Remastered gameplay through GNH P2P on the same LAN. HOST sent 9,022 packets and received 8,824. JOIN reported the reverse. Both peers recorded zero relay gameplay packets and zero local delivery failures. Red Alert 3 was also tested on the same LAN. Internet play for the two C&C profiles still needs a test on separate networks. The 0.7.165 downloader requires a Windows smoke test before release.
