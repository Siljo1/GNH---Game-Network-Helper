> Historical preparation record for 0.7.120. Current source and instructions: [README](../README.md), [Build](BUILDING.md), [Validation](VALIDATION.md).

# GNH 0.7.120 — forum povezave in privzete HOST nastavitve

Osnova: priloženi projekt GNH 0.7.119 (`gnh(9).zip`). Nastavitve zagonov
in poti so povzete po priloženem HOST `config(4).json`.

## Namestitev patcha

Vsebino mape `GNH-Pcem-Helper` prekopiraj v koren projekta 0.7.119,
prepiši priložene datoteke in zaženi `build-installer_helper.bat`.
Patch vsebuje samo spremenjene in nove datoteke.

## Help / Forum

Dodanih je vseh 21 manjkajočih povezav: 19 Direct IP profilov, Magic Carpet 2
v DOSBoxu in The Settlers III v IPXWrapperju. Settlers III uporablja isti
prispevek kot Direct IP profil. Vse vgrajene igre imajo zdaj vpisano povezavo
do konkretnega prispevka. Za Custom in neznane profile ostane kategorija foruma.

## Privzete poti in zagoni

Posodobljene poti iz HOST konfiguracije:

| Profil | Pot |
| --- | --- |
| Dark Angael | `D:\Games\Dark_Angael\GAME.EXE` |
| KKND2: Krossfire | `D:\Games\KKND2 Krossfire\KKND2.exe` |
| Hidden & Dangerous Action Pack | `D:\Games\Hidden and Dangerous Action Pack\HD FF\h&d.exe` |
| Atomic Bomberman Open 97 | `D:\Games\BOMBRMAN\OPEN-BM95.exe` |
| Prey (2017) | `D:\Games\Prey\Chairloader\ChairManager.exe` |
| Terraria dedicated server | `D:\Games\Terraria\TerrariaServer.exe` |

Ostale veljavne poti iz priloženega configa se že ujemajo s projektom.
Pri Prey igro zaženi iz odprtega ChairManagerja kot pri uspešnem testu.

Upoštevani so HOST argumenti za igre in posamezne načine, HOST izbire
dedicated strežnika ter strežniški argumenti. Izbire, ki se razlikujejo od
prejšnjih privzetih vrednosti, so zapisane v ločene HOST ključe. Dosedanji
JOIN argumenti in JOIN izbire dedicated načina so ohranjeni.

- Terraria HOST privzeto uporabi `TerrariaServer.exe` z argumenti
  `-config serverconfig.txt -port 7777`.
- Minecraftovi argumenti so `-Xms512M -Xmx1024M`, kot v priloženem configu.
- Prenesen je shranjeni Quake II argumentni preset z izvirnim imenom,
  argumenti in izbiro.
- HOST izbire načina za Battlefield 2, SimCity 4 in Atomic Bomberman Andrei-Ace
  sledijo priloženemu configu. Terraria prav tako privzeto uporablja dedicated HOST.

To so **vgrajene privzete nastavitve za svežo konfiguracijo**. Obstoječi
`config.json` ima še vedno prednost in ga patch ne prepisuje. Uvoz zajema
poti ter nastavitve zagonov; osebni vzdevek, omrežni naslovi in zadnja aktivna
soba niso del uvoza. Nova konfiguracija začne s prazno kodo sobe.

## Prey

Prey (2017) je označen kot **TESTED** na podlagi uspešnega igranja in
HOST/JOIN UDP logov z dveh računalnikov. Gre za preverjeni način prek GNH:
HOST UDP 27015, JOIN `127.0.0.1:40000`, co-op v0.2.3 / protocol 247.

## Obseg

Relay, spletna stran, baza in posebna aplikacija Dedicated Host ne potrebujejo
posodobitve zaradi tega patcha. Način prenosa igralnih paketov in nameščanje
modov ostajata enaka kot v 0.7.119.
