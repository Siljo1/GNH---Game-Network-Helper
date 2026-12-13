# Game Network Helper 0.7.133

The **Forum/help** button now opens the individual guide for each of the five recently added games:

| Game | Forum guide |
| --- | --- |
| Diablo First Person | [Guide](https://www.siljo-planet.net/thread/guide-diablo-first-person.949) |
| Gothic 3 / G3 Together | [Guide](https://www.siljo-planet.net/thread/guide-gothic-3.950) |
| Penumbra: Black Plague | [Guide](https://www.siljo-planet.net/thread/guide-penumbra-black-plague.951) |
| Penumbra: Requiem | [Guide](https://www.siljo-planet.net/thread/guide-penumbra-requiem.952) |
| Tony Hawk's Underground 2 / THUG2 Co-op | [Guide](https://www.siljo-planet.net/thread/guide-tony-hawk-s-underground-2.953) |

This cumulative source patch includes the unpublished 0.7.131 GitHub updater repair and catalog classifications, plus the 0.7.132 game profiles and updated Penumbra: Overture factory path. It can be applied directly over the 0.7.130 source project, or over the previously supplied 0.7.131/0.7.132 patches. Publish 0.7.133; separate releases for 0.7.131 and 0.7.132 are unnecessary.

The game profiles, network routes, launcher paths and saved settings retain their 0.7.132 behavior. See [the game setup instructions](COOP_GAMES_0.7.132_SL.md) and [the 0.7.132 release notes](RELEASE_0.7.132.md).

Downloads remain on GitHub Releases. Users affected by the redirect error in an older updater must manually download and install the new Windows installer once after it is published. The ZIP patches contain source files; build the Windows application before publishing its installer.

## Maintainer verification, 2026-12-13

The maintainer reported successful joins for all five new games. Paired GNH
logs show TCP 6112 for Diablo First Person and UDP request/reply for both new
Penumbra profiles and Gothic 3. THUG2's successful F10/F11 retest shows both
TCP 5154 and UDP 5153 traffic through GNH with direct P2P paths active.

The [catalog](SUPPORTED_GAMES.md) now lists all 248 profiles, including the five
new games, with mod/engine links and `tested` classifications at the maintainer's
request. Updated build, update, game and signing-application documentation is
included. This documentation refresh keeps the application at 0.7.133; it does
not change game code or require a new application version. See [Validation](VALIDATION.md).
