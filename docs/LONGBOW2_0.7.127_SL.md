# Longbow 2: Patch v GNH 0.7.133

Gumb je bil uveden v 0.7.127 in je vključen tudi v trenutni 0.7.133.

Gumb **Patch** združi dosedanji low-ping popravek in potrjeni popravek TEST4
za pogostejše posodobitve helikopterja v `FLIGHT3.DLE`. Namešča isti štiribajtni
TEST4, ki je bil skupaj z low-ping popravkom preizkušen na PC1 in PC3.

## Uporaba

1. Na obeh računalnikih uporabi GNH 0.7.133 z ujemajočimi različicami igre.
2. Ustavi sobo GNH in popolnoma zapri Longbow 2.
3. Izberi Jane's Longbow 2 ter pravilno pot do `Longbow2x64.exe` ali `LB2.EXE`.
4. Spodaj ob orodjih Firewall/UAC klikni **Patch**. Ponovi na drugem računalniku.
5. Po potrditvi zaženi oba izvoda igre prek GNH. JOIN v TCP/IP meniju vnese
   `127.0.0.1`. HOST ustvari igro in igralca uskladita sedeža/helikopter.

Ločenega APPLY-FLIGHT3/TEST4 skripta za to kombinacijo ne potrebuješ več.
Običajni Host, Join in zagon igre tega popravka ne nameščajo.

## Prepoznana stanja

| Nameščena podprta datoteka FLIGHT3.DLE | Dejanja gumba Patch |
| --- | --- |
| Izvirna 2.09F | Doda low-ping in TEST4 |
| Samo low-ping | Doda TEST4 |
| Samo TEST4 | Doda low-ping |
| Low-ping + TEST4 | Preveri in izpiše already installed; datoteke ne prepisuje |

Preostalih sedem datotek se preverja posamezno; mešanica izvirnih in že
low-ping popravljenih datotek je dovoljena. Vseh osem mora pripadati podprti
različici: `FLIGHT3.DLE`, `FLIGHTD3.DLE`, `FLIGHTS.DLE`, `LB2.EXE`, `TUTOR3.DLE`,
`TUTORD3.DLE`, `TUTORS.DLE`, `WRAPDLL.DLE`.

Pred prvim zapisom se preverijo celoten komplet, velikosti, SHA-256, podpis
spremenjenih bajtov in končni SHA-256. Neznana različica se varno zavrne s
prikazanim hashom; ignoriranje preverjanja ni vključeno. TEST1/2/3 niso podprti
vhodni različici. Vrni znano izvirno, low-ping ali TEST4 datoteko.

## Varnostne kopije

Za vsako dejansko spremenjeno datoteko nastane preverjena kopija trenutnega
stanja v mapi igre `gnh-longbow-backups`. Ime vsebuje ime datoteke in celotni
SHA-256 trenutnega stanja, na primer `FLIGHT3.DLE.<sha256>.bak`.

Obstoječe kopije `.gnh-low-ping-original`, `.gnh-player16-test4-backup` in druge
stare kopije se ohranijo. Njihova različna izhodišča ne blokirajo popravka.
Pravilna nova kopija se ponovno uporabi; če se njena vsebina ne ujema z imenom,
se stara ohrani in nova dobi dodatno zaporedno številko. Brez vseh uspešno
shranjenih kopij se nobena igralna datoteka ne spremeni.

Ob napaki zapisa se poskusi povrniti vse že začete spremembe; preverjene kopije
ostanejo. Za ročno povrnitev zapri igro in GNH, izberi kopijo želenega prejšnjega
stanja in jo kopiraj nazaj pod prvotnim imenom, brez hash/.bak pripone. Kopija
pred zadnjim klikom lahko že vsebuje low-ping ali TEST4 — ni nujno tovarniški
izvirnik. Ohrani lastno celotno kopijo igre za povrnitev druge različice.

## Kaj spremeni

- Low-ping uporablja iste preverjene bajtne razlike kot prejšnji gumb.
- TEST4 spremeni štiri bajte samo v `FLIGHT3.DLE`: izvirni interval posodobitve
  igralca 500 ms spremeni v 62,5 ms (16 Hz) in ohrani ustrezno vmesno posodobitev.
- `Longbow2x64.exe`, `Longbow2x64.dll`, grafični/Glide dodatki in INI nastavitve
  niso del tega popravka. Ne dodaja omejitve FPS ali procesorske afinitete.
- TCP in UDP ohranita izvirna vrata igre **26210**, ločena lokalna vrata
  pomožnika so **40000**. UDP let ostane aktiven po zaprtju TCP menijske povezave.
- `GNH UDP FLOW [longbow2 ...]` zdaj poroča števce dejanskih igralnih datagramov
  tudi med letom. TCP `CHANNEL RTT` velja za TCP dostavo in ni meritev latence leta.

## Obseg potrditve

Uporabnik je potrdil skupni let v istem helikopterju na PC1/PC3 z GNH 0.7.126,
low-ping in točno tem TEST4. 0.7.127 to kombinacijo združi pod gumb. Drugih
različic igre, oddaljenih povezav (tudi prejšnjega testa z Avstralijo) in več
igralcev s to objavo ne razglašamo za preverjene. Vzdrževalec je po vključitvi
gumba potrdil uspešno delovanje na PC1/PC3. Vsak nov installer še vedno zahteva
običajen Windows preizkus pred objavo.

[Help / Forum](https://www.siljo-planet.net/thread/guide-jane-s-longbow-2.906)

## Preverjanja izvorne kode 0.7.127

- Uspešna produkcijska gradnja TypeScript/Vite za GNH in Relay Host.
- Javni `npm run check:ci`: preverjeni katalog 240 profilov, novi profili,
  ročni gumb in blokada ob aktivni sobi, poti, argumenti in povezave.
- 19 uspešnih Rust core testov; dodatni test z dejanskimi igralnimi datotekami
  je bil zagnan ločeno in je uspešen za vsa štiri stanja FLIGHT3 ter ponovni klik.
  Datoteke igre za ta test niso vključene v repozitorij ali paket.
- 114 testov poti in migracije nastavitev; 16 preverjanj TCP/UDP in meritev;
  8 preverjanj zakasnelih/izgubljenih potrditev TCP prenosa.
- 53 izvedb dejanskih x86 Winsock rut v emulaciji procesorja.
- Uspešno preverjanje tipov/metadata celotne Windows x64 Rust aplikacije z
  zaklenjenimi odvisnostmi. Uporabljen je bil ločen adapter za vire v Linux
  okolju; produkcijski `build.rs` je ohranjen. To ni gradnja Windows EXE/NSIS.

Končni Windows installer zgradi lokalno ali z GitHub workflowom
**Windows build (unsigned)**; nato preveri gumb in igro na obeh računalnikih.
