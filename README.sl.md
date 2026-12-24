# Game Network Helper (GNH)

Trenutna izvorna različica: **0.7.149**.
[Novosti](docs/RELEASE_0.7.149.md).

GNH poveže podprte igre prek kode sobe. Pripravi lokalni naslov igre, poskusi
neposredno povezavo med igralci in ohrani relay kot rezervno pot.

Podpira Direct IP UDP/TCP, IPXWrapper, DOSBox IPX, PCem ter Screen Mirror za šest
iger. HOST in JOIN imata ločene nastavitve. Priložen je tudi izvorni projekt
izbirnega Relay Hosta. Katalog vsebuje **257 profilov iger in emulatorjev**,
povezave do modov/pogonov ter neposredne vodiče. Na objavljenem seznamu imajo
vsi vnosi po zahtevi vzdrževalca oznako **tested**; obseg potrditve je naveden v
[preverjanjih](docs/VALIDATION.md). Igre, ROM-i in komercialne datoteke niso vključeni.

- [Preizkus Borderlands in diagnostika IPXWrapper](docs/BORDERLANDS_IPX_0.7.142_SL.md)
- [Navodila za uporabo](docs/USER_GUIDE.md)
- [Posodobitve na GitHubu, izdaje in podpisovanje](docs/GITHUB_SETUP_SL.md)
- [Gradnja iz kode](docs/BUILDING.md)
- [Seznam profilov](docs/SUPPORTED_GAMES.md)
- [Forum](https://www.siljo-planet.net/forum/game-network-helper-gnh.6)
- [Discord](https://discord.com/invite/ZqGRBGF8JV)

Za igranje izberita isto igro in združljivo različico. HOST ustvari sobo,
JOIN vnese njeno kodo. V igri uporabita naslov ali meni iz navodil profila.
Naslov 127.0.0.1 in vrata niso enaki pri vseh profilih. Pri THUG2 Story Co-op
uporabita **F10/F11** in postopek iz [vodiča](docs/COOP_GAMES_0.7.132_SL.md).

Objavljeni installerji so na [GitHub Releases](https://github.com/Siljo1/GNH---Game-Network-Helper/releases/latest).
Izvorna koda je lahko novejša od zadnjega objavljenega installerja. Starejši
updaterji s težavo preusmeritev potrebujejo enkratno ročno namestitev novega
installerja po objavi; glej [navodila za posodobitev](docs/UPDATER_0.7.131_SL.md).

Lastna koda je objavljena z [licenco MIT](LICENSE), ki je odprtokodna.
Licence drugih komponent so navedene [posebej](THIRD_PARTY.md).
Prijava za SignPath Foundation je oddana; odobritev in nastavitev
[podpisovanja](CODE_SIGNING.md) še nista potrjeni. Gradnje so nepodpisane.
Preberi tudi [zasebnost](PRIVACY.md).
