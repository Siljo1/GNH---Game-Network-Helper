# Pet co-op iger v GNH 0.7.133

Profili so bili uvedeni v 0.7.132; neposredni forum vodiči so dodani v 0.7.133.

## Namestitev izvornega popravka

Skupni paket **0.7.133** vključuje vse spremembe iz 0.7.131 in 0.7.132. GitHub paket uporabi neposredno na javnem projektu 0.7.130, lokalni paket pa na projektu 0.7.130 z dodatkom TypeScript 7; oba lahko uporabiš tudi čez predhodna popravka. Vmesnih izdaj ni treba objavljati.

1. Za lokalni projekt uporabi `LOCAL`, za javni repozitorij `GITHUB`.
2. Vsebino mape `patch` prekopiraj v koren ustreznega projekta in zamenjaj vse priložene datoteke. Ohrani podmape, tudi `.github` pri javnem paketu.
3. Izvedi `npm ci` in običajni postopek gradnje. `build-installer_helper.bat` že izvede `npm ci`; pred starim `build-portable_helper.bat` ta ukaz izvedi ročno.
4. Za nove profile na obeh računalnikih uporabi GNH **0.7.133** in ujemajoče različice igre ter dodatkov.

## Privzete poti in vrata

| Igra | Privzeti program | Vrata |
| --- | --- | --- |
| Diablo First Person | `D:\Games\Diablo First Person\Diablo First Person 1.0.2.exe` | TCP 6112 |
| Tony Hawk's Underground 2 | `D:\Games\Tony Hawk's Underground 2\THEMOD 1.3.exe` | UDP 5153 + TCP 5154 |
| Penumbra: Black Plague | `D:\Games\Penumbra Collection\Black Plague\coop\Black Plague Co-op.exe` | UDP 7790 |
| Penumbra: Requiem | `D:\Games\Penumbra Collection\Black Plague\coop\Requiem Co-op.exe` | UDP 7790 |
| Gothic 3 | `D:\Games\Gothic 3\Gothic3.exe` | UDP 34567 |
| Penumbra: Overture | `D:\Games\Penumbra Collection\Overture\overture.exe` | UDP 7777, JOIN prek 40000 kot doslej |

Spremenjena je privzeta pot za Overture. Če imaš že shranjeno svojo pot, jo GNH ohrani; po potrebi v aplikaciji izberi novo lokacijo. Novi profili ohranijo izbrane launcherje, argumente in obstoječe nastavitve iger.

## Diablo First Person

Zaženi GNH HOST oziroma JOIN ter izbrani launcher. Gostitelj v igri ustvari **TCP/IP** igro, drugi igralec pa izbere TCP/IP in naslov **127.0.0.1**, vrata **6112**. Uporabi podani launcher; ta sam zažene svoj DevilutionX z ustreznimi podatkovnimi in shranjevalnimi mapami.

Povezavi: [Diablo First Person](https://drelvak.pages.dev/diablo-first-person/) in [DevilutionX](https://github.com/diasurgical/devilutionx).

## Tony Hawk's Underground 2

Uporabi THEMOD z nameščenim [THUG2 Co-op](https://github.com/LeftGamer1/thug2-coop). V `coop.ini` naj bo `port=5153`; na JOIN nastavi `host_address=127.0.0.1`. Po zagonu ustrezne sobe GNH gostitelj uporabi **F10**, drugi igralec **F11**, nato gostitelj začne zgodbo. GNH ločeno prenaša UDP 5153 za igro in TCP 5154 za modovo sinhronizacijo zgodbe.

Preizkus 13. decembra 2026 je s F10/F11 potrdil dejanski TCP 5154 in UDP 5153 promet skozi GNH ter uspešno skupno igranje. Običajni LAN seznam ni ta preizkušeni co-op postopek; v prvem takem poskusu promet v GNH ni bil zaznan.

## Penumbra: Black Plague in Requiem

Izberi ustrezno igro in njen co-op launcher. Po zagonu GNH gostitelj v meniju Multiplayer izbere gostovanje, drugi igralec pa povezavo po IP na **127.0.0.1**, vrata **7790**. V `coop\bpcoop.cfg` ohrani `port=7790`. Profila imata ločeni identiteti sob, zato na obeh računalnikih izberi isto igro.

Dodatek: [Penumbra: Black Plague + Requiem Co-op](https://github.com/QuasiInteractive/penumbra-blackplague-coop).

## Gothic 3

V `g3together.ini` uporabi `transport=udp` in `port=34567`. HOST potrebuje `role=host`; JOIN `role=client` in `address=127.0.0.1`. Po zagonu sobe GNH gostitelj naloži kampanjo, vstop drugega igralca pa nato vodi mod. Uporabi ujemajoče različice igre in dodatkov.

Povezavi: [G3 Together](https://github.com/GGM1k3y23/g3-together) in [podani Parallel Universe Patch](https://www.moddb.com/downloads/gothic-3-parallel-universe-patch-v101).

## Forum / help

- [Diablo First Person](https://www.siljo-planet.net/thread/guide-diablo-first-person.949)
- [Gothic 3](https://www.siljo-planet.net/thread/guide-gothic-3.950)
- [Penumbra: Black Plague](https://www.siljo-planet.net/thread/guide-penumbra-black-plague.951)
- [Penumbra: Requiem](https://www.siljo-planet.net/thread/guide-penumbra-requiem.952)
- [Tony Hawk's Underground 2](https://www.siljo-planet.net/thread/guide-tony-hawk-s-underground-2.953)

## Sličice

Povezave uporabljajo `https://www.siljo-planet.net/ab/public/assets/game_thumbs/gnh/` in imena, ki so bila podana:

- `DiabloFP.webp`
- `Thu2.webp`
- `PenubraBP.webp`
- `PenubraR.webp`
- `Gothic3.webp`

Slike ostanejo na tem mestu na strani. V tem izvornem paketu niso priložene.

## GitHub in updater

Vse datoteke iz paketa `GITHUB` naloži skupaj v eno vejo/pull request. Po uspešnih preverjanjih združi v `main` in zaženi **Windows build (unsigned)**. Nato objavi **0.7.133** na GitHub Releases in prek dosedanjega admin obrazca posodobi GNH manifest z URL-jem ter SHA-256 novega installerja.

Prenosi ostanejo na GitHubu, spletnih datotek ni treba zamenjati. Uporabniki s starim downloaderjem, tudi Floydii, morajo po objavi **enkrat ročno namestiti novi 0.7.133 installer po objavi**. Ta različica že vsebuje popravek preusmeritev iz 0.7.131.

## Preverjanje

```text
npm run check:coop-games
npm run check:native-lan
npm run check:updater
npm run check:ci
```

`check:ci` je javni nabor preverjanj; lokalni projekt ima svoje obstoječe gradbene skripte. Preverjanje nativnih pravil potrebuje Rust. Na Linux preverjanje updaterja uporablja `pwsh`, na Windows pa `powershell.exe`.

Vseh pet profilov ima oznako **tested**. Vzdrževalec je 13. decembra 2026 potrdil uspešno pridružitev; parna GNH loga potrjujeta promet skozi helper pri vseh petih. THUG2 je bil dodatno uspešno preizkušen s F10/F11, TCP 5154 in UDP 5153. Obseg velja za preizkušeni namestitvi, ne za vsako različico igre ali omrežje. Podrobnosti so v [trenutnih preverjanjih](VALIDATION.md).
