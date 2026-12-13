# Penumbra: Overture, Thief II, Gothic in Gothic II — GNH 0.7.133

Profili so bili uvedeni v 0.7.121. Spodnja navodila veljajo tudi za trenutni GNH.

GNH **0.7.133** podpira **Penumbra: Overture**, **Thief 2 - The Metal Age**, **Gothic** in **Gothic 2**. Vse štiri imajo status **tested**: uporabnik je 6. decembra 2026 potrdil uspešno pridružitev in igranje, oba GNH loga pa kažeta dejanski promet igre v obe smeri. Neposredne Help / Forum povezave so vključene. Overture ima od 0.7.132 novo privzeto pot, mrežne poti in vrata pa ostanejo enaki. Igre in modi niso vključeni v patch.

## Lokalna nadgradnja

1. Zapri GNH in igre. Uporabi trenutni installer ali ustrezni skupni izvorni paket **0.7.133**. Pri izvornem paketu vsebino mape **patch** kopiraj v koren projekta in ohrani podmape.
2. Ohrani svoj config.json in podatke iger. Izvorni projekt zgradi po običajnem postopku; starega popravka 0.7.121 ni treba nanašati posebej.
3. V razdelku Direct IP / DirectPlay / Native izberi novo igro. Vnesene so zahtevane privzete poti, slike, GOG, PCGamingWiki in povezava do moda.
4. Igre zaženi prek GNH na obeh računalnikih; koda sobe in izbrani profil se morata ujemati. Gostitelj igra v isti igri — ti profili ne zaganjajo posebnega headless dedicated strežnika.

Vse datoteke v mapi patch so izvorne datoteke oziroma razvojna preverjanja. Testov ne nalagaj na spletno stran; igre jih ne potrebujejo med delovanjem.

## Povezovanje

| Igra | Izvorni port gostitelja | JOIN v igri |
|---|---|---|
| Penumbra: Overture | UDP 7777 | Direct connect: **127.0.0.1:40000**; po naloženem nivoju je možen tudi F10 |
| Thief 2 - The Metal Age | DirectPlay 8 / UDP 5198 | Multiplayer → Join; če zahteva naslov, **127.0.0.1**; GNH izvede preusmeritev na svoj lokalni IPv4 helper |
| Gothic | UDP 1234 | server v GothicCoopConfig.json: **127.0.0.1**, nato privzeta tipka **F2** |
| Gothic 2 | UDP 1234 | server v GothicCoopConfig.json: **127.0.0.1**, nato privzeta tipka **F2** |

**Penumbra:** namesti isti Co-op build in iste modele na obeh računalnikih. HOST v GNH odpre sobo, naloži kampanjo in v modu izbere Host oziroma F11. GNH pred zagonom pripravi multiplayer.cfg: HOST port 7777, JOIN privzeti lokalni port 40000, izklopljeno samodejno gostovanje/pridružitev in javno oglaševanje prek modovega masterja. Ime, lik, gesla in igralne nastavitve ostanejo. Prvotna datoteka se enkrat shrani kot multiplayer.cfg.gnh-backup. Na JOIN uporabi Direct connect na zgornji naslov; spletni/LAN seznam v samem modu ni nadomestilo za GNH kodo sobe.

**Thief 2:** izberi Thief2MP.exe in uporabljaj ujemajoči se NewDark ter datoteke dark_net.*. HOST v igri ustvari multiplayer sobo na 5198, JOIN odpre pridruževanje. Profil ima lastno DirectPlay 8 pot **55027**; obstoječi Cultures 2 in H&D 2 ostaneta na svojih poteh. GlobalServer je le master/seznam strežnikov (5199), zato ni potreben za ta GNH profil. Pridružitev in UDP promet sta v logih ločena dogodka.

**Gothic / Gothic 2:** v vsaki namestitvi samo spremeni vrednost obstoječega ključa **server** v system/GothicCoopConfig.json na **127.0.0.1**. Če imaš dodan ključ **port**, naj bo **1234**; če ga ni, mod privzeto uporablja 1234. Ne zamenjaj cele konfiguracije: ostali ključi morajo ostati. HOST naloži igro in pritisne F1, JOIN po vstopu v GNH sobo naloži igro in pritisne F2. Če si tipke prilagodil, uporabi svoje. Za Gothic 1 potrebuješ G1 plugin, za Gothic II Gold / Night of the Raven pa G2A in zahteve Union. GNH njunih mod datotek in nastavitev ne spreminja. Profila imata ločene sobe kljub istim vratom.

Uporabljene poti:

- D:\Games\Penumbra Collection\Overture\overture.exe
- D:\Games\Thief 2 - The Metal Age\Thief2MP.exe
- D:\Games\Gothic\system\GothicMod.exe
- D:\Games\Gothic 2 Gold\system\Gothic2.exe

Slike so vezane na obstoječe spletne datoteke /ab/public/assets/game_thumbs/gnh/overture.webp, thief2.webp, gothic1.webp in gothic2.webp.

## Preverjanja ob uvedbi 0.7.121

Uspešni so TypeScript/Vite build, dejanski HOST/JOIN UI in launch testi vseh štirih novih profilov, 93 prenosljivih Rust testov native poti (vključno s Penumbra config/backup ter Thiefovim ločenim kontrolnim endpointom), 390 obstoječih x86 socket/DP8 regresijskih primerov, preverjanja starih profilov, shranjenih argumentov in relay build cache.

Različica za javni repozitorij je dodatno prestala lokalni **npm run check:ci**, ki vključuje objavne preglede in preverjanja profilov. Pri tej dopolnitvi so ponovno preverjeni lokalni TypeScript/Vite build, vsi štirje profili, dejanski forum resolver, javni check:ci in 93 prenosljivih Rust testov. V tem okolju ni bil izdelan Windows EXE/NSIS; uporabnik je prejšnji lokalni build 0.7.121 uspešno zgradil in odigral vse štiri igre.

Pregledani GNH logi 6. decembra 2026 kažejo naslednje prejete/posredovane pakete prek helperjev:

| Igra | HOST → JOIN | JOIN → HOST | Help / Forum |
|---|---:|---:|---|
| Penumbra: Overture | 5810 | 9447 | [Prispevek](https://www.siljo-planet.net/thread/guide-penumbra-overture.904) |
| Thief 2 - The Metal Age | 592 | 546 | [Prispevek](https://www.siljo-planet.net/thread/guide-thief-ii-the-metal-age.905) |
| Gothic | 6913 | 634 | [Prispevek](https://www.siljo-planet.net/thread/guide-gothic.902) |
| Gothic 2 | 3457 | 438 | [Prispevek](https://www.siljo-planet.net/thread/guide-gothic-ii.903) |

Pri Thief 2 je dodatno potrjen uspešen DirectPlay Connect (connect-done=1, HRESULT=0x00000000, route-errors=0). Status tested pomeni uspešno preizkušeno igranje prek GNH pri navedenih namestitvah. Logi ne dokazujejo popolne odsotnosti dodatnega prometa LAN ali uspeha v vsaki različici igre oziroma omrežju.

Primarni viri:

- https://github.com/QuasiInteractive/penumbra-overture-coop (NetworkManager / multiplayer.cfg, pregledana revizija 534b39a2ea945d334fba21972f718df8696ecf94)
- https://github.com/Gothic-Workshop/GothicCoop (Client, Server, Plugin in Global; v60, pregledana revizija 5af6641aca0707befcfac4d167b0c4c833a09b2f)
- https://github.com/Xanfre/T2Fix ter priložena Thief2MP.exe in dokumentacija GlobalServer
