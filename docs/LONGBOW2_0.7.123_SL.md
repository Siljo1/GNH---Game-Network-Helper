> Zgodovinski zapis. Za trenutni GNH 0.7.133 uporabi [Patch](LONGBOW2_0.7.127_SL.md), [nadaljevanje po pavzi](LONGBOW2_0.7.128_SL.md) in [trenutna preverjanja](VALIDATION.md).

# GNH 0.7.123 — Longbow 2, meritev med letom

> Poznejši zajem je potrdil UDP let zunaj starega TCP tunela. Arhivska razlaga uvedbe UDP je v [opombah 0.7.125](LONGBOW2_0.7.125_SL.md).

Posodobitev: [0.7.124 — ponavljanje paketov pri daljšem RTT](LONGBOW2_0.7.124_SL.md).

## Zakaj se je stari ping ustavil

V uporabnikovih logih 0.7.122 je igra po začetni povezavi nehala pošiljati
prepoznavne nativne ping zapise. Promet leta se je nadaljeval, log pa je ponovno
izpisoval iste štiri oziroma pet začetnih vzorcev. Samo pogostejši izpis tega
števca ne bi dal novih meritev med igranjem.

## Nova sprotna meritev

`GNH LONGBOW2 CHANNEL RTT` meri povratni čas po odprtem kanalu igre. Med novim
prometom igre pošlje največ eno zahtevo na pet sekund. Oddaljeni helper jo potrdi
šele, ko uspešno zapiše vse bajte igre do označenega mesta v svoj lokalni socket
Longbow 2. Zahteva in odgovor uporabljata isti način pošiljanja kot podatki igre:
zanesljivi P2P, če je na voljo, sicer obstoječi WebSocket relay.

To je **RTT poti GNH do predaje podatkov socketu igre**. Vključuje čakanje v
vrstah helperjev in transporta ter oddaljeni zapis v socket. Ne meri, kdaj motor
igre podatke prebere, izračuna stanje ali izriše helikopter. Tudi uspešen zapis
v socket sam ne potrdi uspešne pridružitve igralca. Nativni game-path RTT in
game-reported vrednost zato ostaneta ločena.

Zahteve so poseben kontrolni tip okvirja GNH. Ne pošiljajo se v socket igre,
ne spreminjajo nativnih paketov in ne patchajo nobene datoteke igre. Vsaka meritev
potrebuje ujemajoči se žeton in število dostavljenih bajtov na istem odprtem
kanalu. Potekle ali podvojene potrditve ne dajo vzorca. Zamenjan kanal dobi nov
žeton, zaprti kanal pa ne sprejema več meritev.

Oba računalnika potrebujeta **GNH 0.7.123 ali novejši**. Obstoječi relay že
posreduje binarne okvirje nespremenjene, zato njegov popravek ni potreben. S
starejšim helperjem igranje ostane na dosedanji poti, nove meritve pa lahko ostanejo
`not measured`; to ne pomeni pinga 0 ms ali potrjene napake povezave.

## Kaj se izpiše

Log se osveži približno vsakih deset sekund in ob zaprtju kanala:

- `latest`: zadnji potrjeni vzorec in njegova starost;
- `last-10s`: najmanjši, povprečni in največji RTT zadnjih desetih sekund;
- `session`: statistika celotnega TCP kanala, vključno z začetkom povezave;
- `requests` in `timeouts`: poslani kontrolni zahtevki in zahtevki brez pravočasne potrditve.

`GNH LONGBOW2 NATIVE PING` ohrani pasivno merjenje originalnih paketov in
prikaže `sample-age` ter `field-age`. Vrednosti brez posodobitve več kot deset
sekund dobijo oznako **STALE**. Nova meritev kanala se ne prišteva k nativnim
vzorcem. Brez novih podatkov igre se nove zahteve ne pošiljajo; log izpiše starost
zadnjega vzorca in prazen sveži interval.

## Ostale spremembe

- Longbow 2 ima status **tested** po uporabnikovem potrjenem skupnem letu z enakim
  premikanjem na obeh računalnikih ter ujemajočih se števcih native TCP prometa.
  Nova meritev kanala še potrebuje uporabnikov preizkus med letom na Windows.
- [Help / Forum](https://www.siljo-planet.net/thread/guide-jane-s-longbow-2.906)
  odpre neposredno temo za Longbow 2.
- `Patch low ping` in `Patch LAN module` za Guns, Gore & Cannoli 2 sta prestavljena
  v spodnjo vrstico pri Firewall/UAC, skupaj z dejanjem za Interstate ’76.
  Patchanje ostaja ročno; zagon igre ga ne sproži.

## Preizkus na dveh računalnikih

1. Posodobi in zgradi GNH na obeh računalnikih. Za novo diagnostiko ni treba
   ponovno nanašati ročnega low-ping popravka igre.
2. Pridružita se isti igri in opravita vsaj dve minuti dejanskega skupnega leta.
3. V `CHANNEL RTT` morajo naraščati vzorci tudi med letom; za njegov trenutni
   razpon uporabi `last-10s`, ne celotnega `session`.
4. Po zaprtju igre pošlji oba zaključna loga. Iz njiju se lahko preverijo sveži
   vzorci, trajanje in števci prometa, ne pa čas izrisa ali vsak dodaten promet LAN.

Avtomatska preverjanja uporabljajo produkcijske Rust module, kodek okvirjev in
P2P fragmentacijo prek lokalnih UDP socketov, obstoječo funkcijo relay posredovanja,
petminutni simulirani čas, odložene zapise, potekle/napačne žetone in staranje
nativnih meritev. Ne izvajajo igre ali simulirajo njenega motorja.
