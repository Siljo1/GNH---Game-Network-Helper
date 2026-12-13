> Zgodovinski zapis. Za trenutni GNH 0.7.133 uporabi [Patch](LONGBOW2_0.7.127_SL.md), [nadaljevanje po pavzi](LONGBOW2_0.7.128_SL.md) in [trenutna preverjanja](VALIDATION.md).

# GNH 0.7.124 — Longbow 2 na povezavah z daljšim RTT

> Poznejši zajem je potrdil UDP let zunaj starega TCP tunela. Arhivska razlaga uvedbe UDP je v [opombah 0.7.125](LONGBOW2_0.7.125_SL.md).

## Povod in potrjena napaka

Uporabnik je lokalno potrdil skupni let, pri povezavi z igralcem iz Avstralije pa
sta se ustavila na črnem zaslonu. Po izhodu drugega igralca se je prvemu prikazala
igra. To podpira možnost čakanja med multiplayer inicializacijo, vendar samo po
sebi ne določa vzroka.

Priloženi logi 0.7.122 vsebujejo več nativnih RTT meritev okoli 275 ms, v enem
problematičnem poskusu pa helper RTT okoli 550 ms, več ponovnih aktivacij P2P in
en nativni vzorec 6550 ms. Native in helper RTT nista ista meritev. Končni števci
poskusa 813350402 so zapisani ob različnih časih, zato razlike bajtov same ne
povedo natančnega števila izgubljenih paketov.

Pregled kode je pokazal konkreten problem: čas ponovitve je bil omejen na 200 ms,
ACK-gap popravilo pa je isti nepotrjeni okvir lahko znova poslalo že po 2 ms.
Pet takih poskusov porabi omejeni proračun ponovitev. Ob izčrpanju je stara pot
izbrisala čakajoče okvirje in ponastavila zaporedne številke.

V determinističnem preizkusu produkcijske časovne politike z RTT 550 ms, dvema
izgubljenima ACK-oma in rafalom ACK-ov kasnejših okvirjev stara logika ponastavi
tok pri 754 ms. Naslednji veljavni ACK bi prispel pri 950 ms. Nova politika v
istem preizkusu počaka na ACK in ohrani tok. Ta preizkus potrdi napako transporta;
ne dokazuje, da je edini vzrok uporabnikovega črnega zaslona.

## Sprememba

Samo za točno določeni kanal `DIRECT-TCP-longbow2`, v vlogi HOST ali JOIN:

- Osnovni čas ponovitve sledi ocenjenemu RTT in njegovi spremenljivosti, upošteva
  tudi zadnjo daljšo meritev. Meja je 15–5000 ms, pred prvo meritvijo pa 1000 ms.
- Ponovitve istega okvirja uporabljajo postopno daljše čakanje do največ pet
  sekund. Časovnik in ACK-gap popravilo upoštevata enako čakanje, zato rafal
  kasnejših ACK-ov ne porabi vseh poskusov v nekaj milisekundah.
- Ob aktivaciji ACK-gap popravila log `GNH LONGBOW2 WAN RETRY` izpiše helper RTT,
  osnovni RTO in trenutno čakanje. Če proračun ponovitev kljub temu poteče, se
  izpiše `GNH LONGBOW2 P2P RETRY LIMIT`.

Časovniki drugih profilov ostanejo enaki. Zdrav lokalni prenos ne dobi dodatnega
čakanja na podatkovni poti; čaka se pri ponavljanju nepotrjenega okvirja. Vsebina
in format igralnih paketov, nativna ping polja, vrata ter datoteke igre ostanejo
enaki. Obstoječa pravila odpovedi poti ob daljši prekinitvi niso prenovljena v
mehanizem za neprekinjeno obnovo TCP toka.

## Preizkus in praktične omejitve

Posodobi **oba helperja na 0.7.124**, ponovno ustvari sobo in zaženi igri. Relay
ne potrebuje posodobitve, ročnega low-ping popravka igre pa zaradi tega ni treba
ponavljati. Paket vsebuje tudi sprotni `CHANNEL RTT` iz 0.7.123, native starost
meritev, forum temo 906 in premik ročnih patch gumbov k Firewall/UAC.

Z igralcem iz Avstralije ponovita isto misijo. Če se nalaganje ustavi, shrani oba
GNH loga in oba runtime loga pred ponovnim zagonom. Zabeleži približen čas
pritiska na začetek leta in čas izhoda drugega igralca. Pomembni so sveži
`CHANNEL RTT`, `TCP FLOW`, morebitna `WAN RETRY` in `P2P RETRY LIMIT` ter to, ali
se je prvi 3D izris zares začel.

Osem usmerjenih testov preverja 275/550 ms, neznani začetni RTT, izgubljene in
zakasnjene ACK-e, rafal kasnejših ACK-ov, porast RTT, omejeno čakanje ter ohranitev
časovnikov drugih profilov. Stara politika ne opravi šestih teh preverjanj,
popravljena pa opravi vseh osem. Preizkus je simulacija zakasnitev, ne dejansko
igranje prek povezave z Avstralijo.

Sesutje `0xC0000005` po razlaganju `FLIGHT3.DLE` v priloženem runtime logu je
ločeno opažanje po izhodu iz leta. Ta sprememba ne posega v runtime ali njegove
kazalce na razložene module. Lokalno potrjen status igre se ohrani; uspešen let
z Avstralijo še potrebuje uporabnikovo potrditev.
