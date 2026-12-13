# Subnautica in The Long Dark — GNH 0.7.133

Profila sta bila uvedena v 0.7.130 in sta vključena v trenutni GNH.

Oba profila imata status **tested** po potrjenem preizkusu vzdrževalca in
pregledu pripadajočih GNH logov. UDP vrata ostajajo 11000 za Nitrox in 37855
za Sky Co-op; dodatni voice kanal ni del te potrditve.
Na obeh PC-jih uporabi nov GNH ter enake združljive različice igre in moda.
Argumente za zagon pusti prazne. GNH ne namešča modov ali spreminja svetov.

## Subnautica — Nitrox

Privzeta pot: `D:\Games\Subnautica\Subnautica_Nitrox\Nitrox.Launcher.exe`.
Igralni promet uporablja **UDP 11000**. Prvi zajem z oznako JOIN vsebuje
dejanski strežnik Nitrox na PC1; v njem se vidi zagon prek Launcherja.

**HOST**

1. V GNH izberi **Subnautica** in klikni **Host**.
2. V Nitrox Launcherju izberi svoj svet/strežnik ter ga zaženi. Pusti ga odprtega.
3. V Launcherju zaženi **Multiplayer**. Svojega igralca poveži na
   **127.0.0.1**, vrata **11000**.
4. Drugemu igralcu pošlji GNH kodo sobe. Počakaj na povezavo.

**JOIN**

1. V GNH izberi **Subnautica**, vnesi kodo sobe in klikni **Join**.
2. V Nitrox Launcherju zaženi **Multiplayer**.
3. Dodaj strežnik: naslov **127.0.0.1**, vrata **11000**, in se poveži.
   Strežnik zažene samo HOST.

Če nameščeni Nitrox zahteva skrbniške pravice, sprejmi njegov običajni UAC
poziv. GNH uporablja izbrani Launcher in ne izbira sam svetov ali nastavitev.

Povezave: [Steam](https://store.steampowered.com/app/264710/Subnautica/),
[PCGamingWiki](https://www.pcgamingwiki.com/wiki/Subnautica),
[Nitrox](https://github.com/SubnauticaNitrox/Nitrox),
[uradni HOST vodič](https://nitrox.rux.gg/wiki/article/run-and-host-nitrox-subnautica-server),
[uradni JOIN vodič](https://nitrox.rux.gg/wiki/article/join-nitrox-subnautica-server).

## The Long Dark — Sky Co-op Reborn

Privzeta pot: `D:\Games\TheLongDark\tld.exe`. Namesti ustrezen Sky Co-op
Reborn z installerjem in različico MelonLoaderja, ki jo ta build zahteva.
Uporabi združljivo različico igre za isti mod. Namestitev Reborn uporablja
drug protokol kot stari, opuščeni Sky Co-op; profil je za zajeti Reborn.

**HOST**

1. V GNH izberi **The Long Dark** in klikni **Host**.
2. V meniju Sky Co-op ustvari ali naloži večigralski svet in začni gostovanje.
3. Drugemu igralcu pošlji GNH kodo sobe. Privzeti igralni port je **UDP 37855**.

**JOIN**

1. V GNH izberi **The Long Dark**, vnesi kodo sobe in klikni **Join**.
2. V meniju Sky Co-op izberi **Join** in vnesi **127.0.0.1:37855**.

Uporabi ročni IP vnos. Ločeni LAN/platformni beaconi na drugih vratih ne
predstavljajo tega igralnega kanala. Začasna vrata odjemalca so običajna in
jih ni treba vpisovati v GNH.

Sky Co-op ima `VoicePort` privzeto izključen (0). Če ga HOST izrecno omogoči,
dodaj ista UDP vrata v seznam vrat tega GNH profila na obeh PC-jih. Profil
ohrani dejanske številke vrat tudi, če dodatna voice vrata niso zaporedna.
Voice ni bil prisoten v priloženem zajemu in ga je treba posebej preizkusiti.

Povezave: [Steam](https://store.steampowered.com/app/305620/The_Long_Dark/),
[PCGamingWiki](https://www.pcgamingwiki.com/wiki/The_Long_Dark),
[Sky Co-op Installer](https://github.com/RED1cat/SkyCoopInstaller),
[MelonLoader](https://github.com/LavaGang/MelonLoader),
[Sky Co-op Reborn](https://github.com/Filigrani/SkyCoop/tree/Reborn).

## Ponovni preizkus in diagnostika

Po priključitvi vsaj minuto skupaj igrajta. Preverita vidnost in premikanje
obeh igralcev ter skupna dejanja v svetu. Nato shrani oba GNH loga in preveri:

- `GNH UDP FLOW [subnautica_nitrox HOST/JOIN port=11000]`
- `GNH UDP FLOW [the_long_dark HOST/JOIN port=37855]`
- `GNH BIDIRECTIONAL UDP OBSERVED` in povečevanje števcev v obe smeri.

Števci skupaj z uspešnim vidnim igranjem potrjujejo ta igralni tok. Native
zajemi brez GNH tega še ne dokazujejo. Gumba Help/Forum odpreta neposredna
prispevka: [Subnautica](https://www.siljo-planet.net/thread/guide-subnautica.934)
in [The Long Dark](https://www.siljo-planet.net/thread/guide-the-long-dark.935).

Stardew Valley je v tej različici označen **tested**: vzdrževalec je potrdil
pridružitev in skupno igranje na PC1/PC3, števci 0.7.129 pa se natančno ujemajo
(543 paketov / 36.208 bajtov v eno smer, 580 / 135.455 v drugo).
