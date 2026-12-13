# Longbow 2: nadaljevanje po daljši pavzi v GNH 0.7.133

Popravek je bil uveden v 0.7.128 in je vključen v trenutni 0.7.133.

## Vzrok in sprememba

GNH 0.7.127 je po 120 sekundah brez igralnega UDP prometa odstranil gostiteljevo
lokalno vtičnico za oddaljenega igralca. Longbow si ta lokalni naslov IP in vrata
zapomni kot igralčevo identiteto. Po daljši pavzi lahko zato HOST še naprej igra,
JOIN pa ne dobi več njegovih posodobitev. Nova vtičnica bi lahko dobila druga vrata.

0.7.128 ohrani že vzpostavljeno Longbowovo UDP vtičnico za vrata 26210 do zaprtja
sobe GNH. Nadaljevanje deluje tudi, ko prvi paket po pavzi pošlje HOST, JOIN pa
še čaka in ne pošilja novega paketa za ponovno vzpostavitev poti. Naslovi več
igralcev ostanejo ločeni. Stop oziroma nova soba sprosti vse te vtičnice.

Izjema velja samo za profil `longbow2` in njegova native UDP vrata `26210`.
Drugi profili in druga vrata še naprej uporabljajo svoje dosedanje pravilo;
obstoječa izjema NFS Rivals ostane ohranjena. Globalna meja 120 sekund ni odstranjena.

## Namestitev in preizkus na PC1 / PC3

1. Zapri igro na obeh računalnikih ter ustavi sobo GNH.
2. Namesti oziroma zgradi trenutni GNH 0.7.133; starega popravka 0.7.128 ni treba nanašati posebej.
3. Namesti novo aplikacijo na oba računalnika ter ustvari novo sobo.
4. Že nameščena low-ping in TEST4 ostaneta veljavna; gumba Patch ni treba ponovno
   uporabiti. Štirje podprti vhodni hashi in končni bajti popravka so nespremenjeni.
5. Povežita se in preverita skupni let. Na HOST-u bo ob ustvarjeni poti zapis
   `GNH LONGBOW2 UDP PEER RESERVED` z dejanskim rezerviranim lokalnim naslovom.
6. HOST naj pavzo obdrži vsaj **3 minute**, nato nadaljuje let. Preverita, da JOIN
   spet prejema premikanje in da se števci `GNH UDP FLOW` povečujejo na obeh PC-jih.
7. Ponovita še eno daljšo pavzo v isti sobi. Nato Stop in nova soba preverita
   sprostitev starih poti. Če še zamrzne, shrani oba GNH loga pred restartom.

Popravek ne obnavlja že pokvarjene povezave sredi stare misije. Za preizkus
začni z zaprto igro in novo sobo na novi različici.

## Preverjanja ob uvedbi 0.7.128 in meje potrditve

- 19 testov prenosa/meritev: dejanske lokalne UDP vtičnice, produkcijska funkcija
  čiščenja in clock-skoki na 119, 120, 125, 180 ter 600 sekund nedejavnosti.
- HOST-ov prvi paket po pavzi pride na isti shranjeni naslov in se nespremenjen
  dostavi lokalni JOIN igri. Test ne potrebuje novega JOIN paketa ali keepalive.
- Dva igralca ohranita različna lokalna naslova; Stop/izpraznitev sobe dejansko
  zapre vtičnice in omogoči ponovno vezavo njihovih istih vrat.
- Pri drugih profilih in drugih vratih se preveri iztek pri 120 sekundah.
- Kontrolni preizkus s starim pravilom: oba nova Longbow testa odpovesta;
  po popravku sta uspešna. Tako regresija zazna prvotni iztek vtičnice.
- Preverjeni javni CI frontend/katalog, 114 testov poti in nastavitev, 19 Rust
  core testov (1 dodatni test z lastniškimi igralnimi datotekami je preskočen),
  8 testov zakasnelih/izgubljenih potrditev TCP ter Relay Host frontend.

Čas v regresijskih testih se premakne v funkciji čiščenja, podatki pa dejansko
prečkajo lokalne OS vtičnice. To ni živ preizkus Windows igre ali resničen
10-minutni let. Windows x64 Rust metadata/type-check uporablja ločen Linux
adapter za vire in ne zgradi končnega EXE/NSIS installerja. Končni Windows build
in zgornji preizkus pavze mora potrditi uporabnik.

Občasno neuspešno povezovanje v TCP meniju ostaja ločena preiskava; ta izdaja ne
spreminja TCP sprejema ali low-ping/TEST4 datotek. Ob neuspelem povezovanju
shrani oba GNH loga pred ponovnim zagonom.

[Help / Forum](https://www.siljo-planet.net/thread/guide-jane-s-longbow-2.906)
[Navodila za Patch iz 0.7.127](LONGBOW2_0.7.127_SL.md)
