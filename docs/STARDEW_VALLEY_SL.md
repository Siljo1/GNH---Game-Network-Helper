# Stardew Valley prek GNH 0.7.133

Profil je bil uveden v 0.7.129; njegova vrata in način povezave ostajajo enaki.

Profil uporablja domači LAN/IP način igre, UDP 24642. Privzeta pot je
`D:\Games\Stardew Valley\Stardew Valley.exe`. Argumente pusti prazne.

## HOST

1. V GNH izberi **Stardew Valley**, preveri pot do igre in klikni **Host**.
2. V igri izberi **Co-op → Host** in ustvari ali naloži kmetijo.
3. V možnostih večigralstva omogoči **Accept IP connections**. Poskrbi za
   prosto kočo (cabin) za vsakega igralca, ki se bo pridružil.
4. Drugemu igralcu pošlji GNH kodo sobe. Igro in GNH pusti odprta.

## JOIN

1. V GNH izberi **Stardew Valley**, vnesi GNH kodo sobe in klikni **Join**.
2. V igri odpri **Co-op → Join LAN Game** in vpiši **127.0.0.1**.
   Če igra posebej vpraša za vrata, uporabi **24642**.
3. Izberi farmhanda oziroma prosto kočo in preveri skupno igranje.

Na obeh računalnikih uporabi isto različico igre in združljive mode. Za ta
preizkus uporabi **Join LAN Game**; vabila Steam/GOG uporabljajo svojo pot.
Gostitelj igra v običajnem odjemalcu; profil nima namenskega strežnika.

## Preverjanje

Izvorna zajema HOST/JOIN z dne 10. 12. 2026 pokažeta domači UDP promet na
vratih 24642. Igranje prek GNH 0.7.129 je nato potrdil vzdrževalec na PC1/PC3, z natančno
ujemajočimi se števci v obe smeri. Profil ima status **tested**.

Po priključitvi in vsaj minuti skupnega igranja shrani log GNH na obeh PC-jih.
Poišči `GNH UDP FLOW [stardew_valley HOST/JOIN port=24642]` in
`GNH BIDIRECTIONAL UDP OBSERVED`. Števci se morajo povečevati v obe smeri.
Potrditev skupne kmetije in dejanj v igri preverja še uspešno igralno sejo.

GNH za ta profil ne spreminja shranjenih iger, nastavitev ali datotek igre.
Slika se nalaga z obstoječega mesta
`https://www.siljo-planet.net/ab/public/assets/game_thumbs/gnh/Stardew_Valley.webp`.
Gumb **Help / Forum** odpre [vodič za Stardew Valley](https://www.siljo-planet.net/thread/guide-stardew-valley.920).

## Povezave

- [GOG](https://www.gog.com/en/game/stardew_valley)
- [PCGamingWiki](https://www.pcgamingwiki.com/wiki/Stardew_Valley)
- [Uradna navodila za večigralstvo](https://www.stardewvalley.net/multiplayer-troubleshooting-guide/)
- [Uradni vodič za IP povezavo](https://www.stardewvalley.net/mobile-multiplayer-guide/)
