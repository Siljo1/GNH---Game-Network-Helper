> Zgodovinski zapis. Za trenutni GNH 0.7.133 uporabi [Patch](LONGBOW2_0.7.127_SL.md), [nadaljevanje po pavzi](LONGBOW2_0.7.128_SL.md) in [trenutna preverjanja](VALIDATION.md).

# GNH 0.7.122 — Jane's Longbow 2

> Poznejši zajem je potrdil UDP let zunaj starega TCP tunela. Arhivska razlaga uvedbe UDP je v [opombah 0.7.125](LONGBOW2_0.7.125_SL.md).

Posodobitev: [0.7.123 — sprotni ping med letom](LONGBOW2_0.7.123_SL.md). Spodnji opis pasivne diagnostike se nanaša na 0.7.122.

Dodan je profil **Jane's Longbow 2**, s potjo `D:\Games\Longbow2\Longbow2x64.exe`, sliko `longbow2.webp` iz `/ab/public/assets/game_thumbs/gnh/`, povezavama PCGamingWiki in Longbow2x64 ter oznako **Retail** na mestu trgovinskega gumba. Status je **tested**: uporabnik je 6. decembra 2026 potrdil isto premikanje helikopterja na obeh računalnikih pri skupnem letu, par GNH logov pa potrjuje podatke v obe smeri.

## Povezovanje

Namesti isto različico igre in runtime Longbow2x64 na oba računalnika. HOST odpre sobo v GNH in v igri ustvari **TCP/IP** multiplayer igro. JOIN vpiše GNH kodo sobe ter v igri izbere TCP/IP in naslov **127.0.0.1**; igra uporablja TCP **26210**. Argumenti so privzeto prazni. Gostitelj igra v igri, zato za ta profil ni posebnega dedicated strežnika.

Longbowov Winsock strežnik veže naslov iz lokalnega hostname. GNH po prejemu dejanske zahteve za TCP kanal prebere Windows TCP owner table in izbere listener izbrane namestitve Longbow2x64/LB2. Več različnih veljavnih listenerjev je napaka; listener druge namestitve ali helperja se ne uporabi. Iskanje je lokalno in ne odpira poskusnih povezav v LAN. JOIN helper posluša na `127.0.0.1:26210`. Podatkovni transport uporablja običajni GNH P2P s pripravljenim relay fallbackom. Pridružitev in sinhronizirano premikanje med skupnim letom sta potrjena na uporabnikovih računalnikih.

## Ročni gumb Patch low ping

Gumb se pokaže samo za Longbow 2. Pred klikom zapri igro in ustavi GNH sejo. Običajna Host/Join in zagon igre popravka ne nanašata.

Popravek ustreza natanko priloženemu paketu `Longbow2-0.7.044-TCP-ping-fix-2.09F-DDU`: razlike obsegajo 987 bajtov v osmih datotekah `LB2.EXE`, `WRAPDLL.DLE`, `FLIGHT3.DLE`, `FLIGHTD3.DLE`, `FLIGHTS.DLE`, `TUTOR3.DLE`, `TUTORD3.DLE` in `TUTORS.DLE`. Vse datoteke morajo ustrezati znanim originalnim ali že popravljenim SHA-256 vrednostim. Drugačna različica, manjkajoča datoteka ali neustrezen obstoječ backup prekine postopek pred spremembami igre.

Pred pisanjem se nespremenjeni originali shranijo poleg datotek s pripono **.gnh-low-ping-original**. Obstoječ pravilen backup ostane ohranjen, že popravljene datoteke so preskočene, rezultat pa se ponovno prebere in preveri. Ob napaki pisanja se poskuša obnoviti vse začete spremembe iz ohranjenih originalov. Za že popravljene datoteke se ne izdeluje lažnega originalnega backupa. `Longbow2x64.exe`, `Longbow2x64.dll` in INI nastavitve ostanejo enake.

V javni izvorni kodi so samo razlike bajtov in kontrolne vsote; lastniške slike igre ter runtime niso vključeni. Številki različic 2.07F in 2.09F v dokumentaciji runtime ne pomenita, da ta ročni popravek podpira neprepoznane datoteke 2.07F.

## Ping v logu

`GNH LONGBOW2 NATIVE PING` ločeno izpiše:

- **game-reported**: RTT polje iz nativnega `0x3D PING_PACKET`; lahko se nanaša na prejšnji vzorec igre;
- **game-path RTT**: na meji TCP socketov helperja izmerjeno trajanje od odhodnega nativnega pinga do ujemajočega se odgovora (isti igralec, tick in obe imeni na istem kanalu);
- **local-game echo delay**: čas od dostave pinga lokalni igri do njenega odgovora helperju;
- število prepoznanih zapisov, ujemajočih se vzorcev, dvojnikov in pretečenih zapisov; za izmerjene čase so na voljo zadnja, najmanjša, povprečna in največja vrednost.

Paketnega ticka z drugega računalnika se ne uporablja za odštevanje ur. Parser ohrani fragmentirane zapise med TCP branji in prepozna več združenih zapisov; podpira le preverjeno obliko s smiselno omejenimi imeni in vrednostmi. Brez ujemajočih se native zapisov izpiše **no matched samples**, zato nič vzorcev ne pomeni pinga 0 ms. Diagnostika ne pošilja sond in ne spreminja igralnih bajtov. Ločeni `GNH LONGBOW2 TCP FLOW` šteje dejanske bajte med igro in helperjem. Ti podatki se razlikujejo od pinga P2P/rendezvous povezave med helperjema.

## Preverjanje

Uspešni so TypeScript/Vite build, dejanski HOST/JOIN UI in launch testi profila ter blokiranje samodejnega/nenamernega patchanja. Prenosljivi Rust testi preverjajo TCP owner-table izbor, vse delitve native ping zapisa, združevanje, razlikovanje RTT in lokalnega odziva, dvojnike, napačne ključe, časovne omejitve ter omejen pomnilnik. Testi patchanja preverjajo backupe, ponovitve, mešano stanje, neprepoznane datoteke in povrnitev po delni napaki pisanja.

Produkcijski Rust patch je bil dodatno izveden na kopijah dejanskih osmih priponk: vse izhodne SHA-256 vrednosti so enake priloženim popravljenim datotekam. Preverjena sta prvotna in mešana namestitev (LB2/WRAPDLL že popravljena), ponovitve in zavrnitev neznanega bajta brez sprememb. Windows/MSVC Rust tipovni pregled je opravljen z validacijskim build adapterjem brez C/resource linkanja. Celoten Windows EXE/NSIS in dejansko igranje Longbow 2 v tem okolju nista izvedena.

GitHub paket vključuje tudi celoten predhodni dodatek Penumbra: Overture, Thief 2, Gothic in Gothic 2, njihove potrjene statuse in vse štiri neposredne forum povezave iz 0.7.121.

Viri: uporabnikovi priponki `Longbow2(2).zip` in `Longbow_Experimental_Patched.zip`, preverjeni originalni TCP socket/ping bajti ter [Longbow2x64](https://github.com/amalahama/Longbow2x64-Release) (pregledan README/release v0.5-beta, repozitorij bb356f80ba8c8339f98dca7bbe56b40c2a234172). [PCGamingWiki](https://www.pcgamingwiki.com/wiki/Jane%27s_Longbow_2) je referenčna povezava profila.

## Potrjen preizkus 6. decembra 2026

Uporabnik je potrdil, da sta bila igralca v istem helikopterju in na obeh računalnikih videla enak vzlet/premikanje. Zadnji TCP kanal 689639451 je od približno 11:42:52 do 11:44:07 prenesel 65937 bajtov HOST → JOIN in 11590 bajtov JOIN → HOST, s popolnim ujemanjem končnih števcev obeh helperjev. Štirje ujemajoči se native ping vzorci imajo RTT 18–38 ms, povprečno 29,2 ms; te meritve so bile zajete na začetku povezave in se kasneje med tem kanalom niso več osveževale. Game-reported vrednost zadnjega opaženega paketa je 31 ms. Ti podatki potrjujejo opaženi promet in testirano sinhronizacijo, ne pa odsotnosti vsakega morebitnega dodatnega prometa LAN ali podpore za vse različice igre.
