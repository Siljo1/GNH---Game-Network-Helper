> Zgodovinski zapis. Za trenutni GNH 0.7.133 uporabi [Patch](LONGBOW2_0.7.127_SL.md), [nadaljevanje po pavzi](LONGBOW2_0.7.128_SL.md) in [trenutna preverjanja](VALIDATION.md).

# Longbow 2 — preizkusni popravek GNH 0.7.125

## Ugotovitev iz paketnih zajemov

V priloženem preizkusu sta igralca sedela v istem helikopterju, PC3 pa je med
letom poskakoval. Zajema potrjujeta neposreden native UDP promet med obema
računalnikoma na LAN-u. GNH 0.7.124 je za ta profil pripravil TCP lobby,
ni pa usmerjal UDP dela leta. Prejšnja potrditev TCP prometa zato ni bila
potrditev, da tudi let potuje skozi helper.

Vseh 102 izhodnih igralnih UDP paketov, ki jih beleži zajem PC3, obstaja tudi
v zajemu PC1. Zajem PC3 ne vsebuje sprejemne smeri, zato iz manjkajočih
zapisov ne moremo sklepati na izgubljene pakete. Uri računalnikov nista
usklajeni; razlika časovnih oznak ni meritev pinga.

To dokazuje manjkajočo pot za UDP, ne pa vzroka vseh sunkov v prikazu. Podobno
poskakovanje je bilo opaženo tudi neposredno prek IPXWrapperja brez GNH.

## Sprememba

- Longbow profil uporablja TCP in UDP 26210. Stara shranjena nastavitev TCP se
  ob izbiri/zagonu prenese na `mixed`, lokalni naslov pa na `127.0.0.1`.
- GNH ob zagonu igre preusmeri JOIN-ove native povezave na lokalni helper.
  HOST-ova fiksna vrata se vežejo na localhost. JOIN-ov izvorni UDP port ostane
  dinamičen; odgovori se vrnejo na opaženi port.
- UDP tunel ima svojo življenjsko dobo. Zaprtje TCP lobby kanala ob prehodu v
  misijo samo po sebi ne pomeni konca leta.
- Pri že preusmerjenem povezanem socketu se ohrani prvotni naslov HOST-a za
  vračanje odgovorov igri. Ukrep je omejen na Longbowov port.
- Profil je začasno `alpha`, dokler nov skupni let ne potrdi UDP poti. Trenutna
  podpora je namenjena preizkusu z dvema igralcema; več igralcev ni potrjeno.

Popravek ne spreminja `FLIGHT3.DLE`, nastavitev hitrosti simulacije ali datotek
igre. Ročni gumb za low-ping ostane ločen. Strežniške programske opreme relaya
zaradi te spremembe ni treba posodabljati.

## Ponovni preizkus

1. Zgradi 0.7.125 in posodobi GNH na OBEH računalnikih. Zapri stari GNH in igro.
2. Za primerjavo obdrži enaki sveži kopiji igre brez eksperimentalnih FLIGHT3
   popravkov. VMware adapter, ki je povzročal težave pri prejšnjem preizkusu,
   naj ostane izključen.
3. Na obeh izberi Jane's Longbow 2 in igro zaženi z gumbom GNH. Ne zaganjaj je
   posebej pred helperjem, ker se preusmerjanje namesti ob zagonu procesa.
4. HOST ustvari sobo in v igri TCP/IP gostovanje. JOIN uporabi isto kodo sobe,
   v igri pa naslov `127.0.0.1`. Uporabita isto misijo in skupni helikopter.
5. Zabeleži čas klika Fly Mission ter vsaj minuto dejanskega leta. Shrani oba
   GNH loga in, če ponovno delaš paketni zajem, oba zajema.

V dnevniku pričakuj različico 0.7.125, pripravo TCP+UDP in dejanski `UDP FLOW`
v obeh smereh. `DIRECT P2P ACTIVE` pomeni pripravljeno povezavo; sam zase ne
dokazuje igralnega prometa. UDP je veljaven tudi prek rezervnega relaya, če se
neposredna pot ne vzpostavi. Novi zajem mora pokazati UDP podatke skozi GNH in
odsotnost neposrednega native UDP leta med fizičnima naslovoma igralcev.

`CHANNEL RTT` v tem profilu še vedno meri TCP pot lobbyja. Po koncu TCP kanala
se meritev konča; to ni ping leta. Ta izdaja ne dodaja potrjene meritve RTT
native UDP med letom in ne trdi, da je poskakovanje odpravljeno.

## Izvedena preverjanja in meje

- TypeScript/Vite in katalog preverjena za lokalno in javno različico.
- 111 preverjanj native-LAN konfiguracije, vključno s prenosom starega Longbow
  profila, je uspešnih.
- 53 izvedb dejanske generirane x86 kode v CPU emulaciji preveri vezavo,
  connect/sendto/recvfrom/send, nespremenjene igralne podatke, klicno konvencijo,
  druga vrata in ohranitev prvotnega naslova pri že preusmerjenem socketu.
- 16 preverjanj diagnostike in transporta vključuje realne lokalne UDP sockete:
  zahteva in odgovor gresta skozi produkcijski SGT1 kodek po zaprtju TCP lobbyja,
  odgovor pa doseže dinamični JOIN port.
- Predhodna preverjanja ponovitev pri daljši zakasnitvi ostajajo uspešna.
- Windows/MSVC Rust tipovni pregled je uspešen z validacijskim adapterjem.
  Celotna Windows EXE/NSIS gradnja in namestitev runtime hookov v dejansko igro
  v tem okolju nista izvedeni. To mora potrditi novi Windows preizkus.

Ponovljivi pregledi: `npm run check:longbow2`, `npm run check:native-lan`,
`npm run check:longbow2-timing` in `npm run check:longbow2-wan`.
Za dodatni pregled x86 kode namesti `unicorn==2.1.4` v ločeno Python okolje in
zaženi `python tools/check-longbow2-native-routes.py`; potreben je tudi host
prevajalnik Rust. To ni pogoj za uporabo programa ali običajno gradnjo.

Ta dokument nadomešča razlago prejšnjih Longbow opomb, kjer je bil profil na
podlagi skupnega lokalnega leta označen kot potrjen za ves igralni promet.
