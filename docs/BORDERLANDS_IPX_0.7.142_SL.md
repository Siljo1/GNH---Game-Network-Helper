# Preizkus GNH 0.7.142

## Štiri igre Borderlands

Uporabi isti profil in ujemajočo se izdajo igre na obeh računalnikih. Profil **Borderlands (Classic)** uporablja izvirni `Binaries\Borderlands.exe`. Povezava na Steam vodi do izdaje Enhanced, ki potrebuje ločen preizkus.

1. Na obeh računalnikih zapri igro. V GNH izberi ustrezno datoteko EXE in vključi samodejni zagon igre. Začni z novo sobo.
2. Na računalniku HOST izberi **Host**. Ko GNH zažene igro, izberi **LAN** in začni ali naloži kampanjo.
3. Na računalniku JOIN vnesi kodo sobe, izberi **Join** in počakaj, da igro zažene GNH. V igri izberi **LAN** in osveži seznam iger.
4. Izberi gostitelja. Vsaj minuto se skupaj premikajta in preverita, ali oba vidita iste dogodke.
5. Preveri oba dnevnika. Pri `GNH UDP FLOW` za `port=7777` morata med igranjem rasti števca v obeh smereh. Če sta oba računalnika na istem omrežju, za najzanesljivejši preizkus poveži enega prek druge internetne povezave.

Če Windows zahteva skrbniško potrditev, po zagonu v dnevniku poišči
`GNH LAUNCH CONFIRMED`. To potrdi zagon procesa. Pri
`GNH LAUNCH UNCONFIRMED` najprej preveri, ali je okno igre že odprto.
Promet preveri ločeno s števcema UDP 7777.

| Igra in vodič | Iskanje LAN | Igranje | Dodatna vrata ob povezavi |
| --- | --- | --- | --- |
| [Borderlands - The Pre-Sequel](https://www.siljo-planet.net/thread/guide-borderlands-the-pre-sequel.954) | UDP 14001 | UDP 7777 | — |
| [Borderlands (Classic)](https://www.siljo-planet.net/thread/guide-borderlands.955) | UDP 14001 | UDP 7777 | — |
| [Borderlands 2](https://www.siljo-planet.net/thread/guide-borderlands-2.956) | UDP 14001 | UDP 7777 | — |
| [Borderlands 3](https://www.siljo-planet.net/thread/guide-borderlands-3.957) | UDP 14001 | UDP 7777 | UDP 8675 |

Če je seznam prazen, preveri vrstice `GNH LOBBY ROUTE` in promet na 14001. Pri povezovanju GNH uporablja lokalni naslov `127.0.0.1:40140` samo za iskanje. Teh vrat ni treba odpirati na usmerjevalniku. Če se soba prikaže, povezava pa obstane, preveri 7777 in pri trojki še 8675. Pošlji dnevnika obeh strani od zagona do neuspelega poskusa.

## Kako preveriti zamik pri IPXWrapperju

Oba igralca naj uporabita novo različico, ustvarita svežo sobo in igrata vsaj minuto. Za diagnozo zadoščajo ime igre in vrstice `IPXWRAPPER PATH` ter `IPXWRAPPER FLOW` obeh igralcev iz istega časovnega obdobja. Dodajta približen čas, ko je bilo zatikanje najbolj opazno. Pred deljenjem lahko odstranita imeni računalnikov, poti, naslove IP in kodo sobe.

- `[10s]` prikazuje promet v zadnjem intervalu. `[FINAL]` je seštevek celotne seje.
- `direct TX/RX=85/80 relay TX/RX=0/0` pomeni, da je GNH v tem intervalu neposredno poslal 85 paketov in lokalni igri dostavil 80 prejetih paketov. Začetni promet prek relaya lahko ostane v seštevku.
- Če se med igranjem več intervalov polnita le števca `relay`, je promet v teh intervalih tekel prek relaya. Če rasteta obe skupini, primerjaj poti obeh igralcev. Možen je prehod ali različna pot v vsako smer.
- `public-candidate` označuje, ali je GNH pridobil zunanji naslov prek STUN. `active` šteje dosegljive neposredne povezave, `recent` pred kratkim opažene soigralce, `peers` pa vse člane signalne sobe, vključno s tabo.
- `direct RTT` je sveža povratna meritev med dvema programoma GNH. Vrednost `n/a` oziroma črtica v vmesniku pomeni, da sveže meritve ni. Igra lahko doda lastno zakasnitev.
- `direct-send-errors` in `dropped` beležita lokalne napake. Ničla še ne izključuje izgub na internetu. Razlika med TX in RX enega igralca sama po sebi tudi ni merilo izgube.

Za ta preizkus lahko obdržiš obstoječa strežnika `relay` in `pcem-relay`. Za prikaz sličic prenesi datoteko `lib/lobby_room_thumbnails.php` iz paketa SITE v isto mapo na spletni strani. Seznam sob prepozna tudi stare naslove iger.

## Samodejna izbira poti

GNH uporablja omrežno pot sistema Windows. Če iskanje igre ob hkratni uporabi omrežij LAN in Wi-Fi ne deluje, poskusi z eno povezavo. Pri dveh igralcih je Path RTT meritev med pomočnikoma po aktivni poti. IPXWRAPPER RELAY RTT kaže zadnjo vrednost in povprečno absolutno razliko med zaporednimi meritvami v zadnjih 12 sekundah. Preveri še FLOW za igralni promet.
