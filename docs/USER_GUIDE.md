# Using GNH

## Before playing

Install the same compatible game/version/mod on each computer. Select its GNH
profile and choose the executable once; paths are remembered per game. Read its
Help / Forum guide for version requirements, hosting menus and local endpoint.
A game supporting LAN does not automatically make every version compatible.

## Host and Join

HOST creates a room and hosts inside the game, or starts a supported dedicated
server. Share the displayed room code. JOIN enters it; GNH selects the room's
profile and hosting mode. Follow the address/port displayed for that profile.
Some games join in their own menus and deliberately have no connect argument.

HOST/JOIN launch arguments and dedicated choices are independent. Changing a
JOIN setting does not overwrite HOST arguments. Select a saved server argument
preset or use **+**, **Save** and **Remove** to manage per-game presets.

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
