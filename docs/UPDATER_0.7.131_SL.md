# GNH 0.7.131: popravek posodobitev z GitHuba

## Vzrok napake

Verzije do vključno 0.7.130 pri prenosu installerja uporabljajo `MaximumRedirection 0`. GitHub povezavo do Release asseta običajno preusmeri na svoj strežnik z datotekami. Zato se preverjanje nove verzije konča uspešno, prenos EXE-ja pa odpove z napako `MaximumRedirectExceeded`.

GNH 0.7.131 pri prenosu sledi največ petim preusmeritvam. Vsak naslov preveri pred zahtevo, ohrani HTTPS, zavrne zanke in izbriše nedokončan prenos. Preverjanje SHA-256 ter preverjanje NSIS installerja ostaneta pred zagonom namestitve. HTTP je dovoljen samo za lokalne avtomatizirane preizkuse, ki se že začnejo na localhostu.

EXE se še naprej prenaša z GitHub Releases. Datoteke poslane spletne strani niso del tega popravka.

## Lokalni projekt

1. Uporabi paket `LOCAL` za svoj projekt 0.7.130 z že dodanim TypeScript 7 popravkom.
2. Vsebino mape `patch` prekopiraj v koren projekta in zamenjaj vse priložene datoteke. Ohrani poti do map.
3. Zaženi `npm ci`, nato svoj običajni postopek gradnje. `build-installer_helper.bat` že izvede `npm ci`. Pred uporabo starega `build-portable_helper.bat` ta ukaz izvedi ročno.
4. V aplikaciji preveri verzijo **0.7.131**.

## GitHub in nova izdaja

1. Vsebino mape `patch` iz paketa `GITHUB` naloži v eno vejo/pull request. Ta paket je pripravljen za javni projekt 0.7.130 z že združenima nadgradnjama TypeScript 7 in Vite.
2. Počakaj na uspešen CI in združi v `main`.
3. Za `main` zaženi **Windows build (unsigned)**. Pred gradnjo se izvede tudi preverjanje updaterja z Windows PowerShellom.
4. Po uspešni gradnji ustvari stabilno izdajo **0.7.131** in objavi njen novi `Game.Network.Helper_0.7.131_x64-setup.exe` kot GitHub Release asset po obstoječem postopku z licencami in viri.
5. V obstoječem admin obrazcu na strani uporabi GitHub Release URL s konkretnim tagom `0.7.131`, preveri SHA-256 novega EXE-ja in označi uporabo te verzije za GNH app update. Ne uporabljaj hasha starega installerja 0.7.130.

Manifest lahko ostane na dosedanjem naslovu. Njegov `url` naj še vedno kaže na GitHub Release asset. Obstoječega admin sistema za downloade zaradi tega popravka ni treba spreminjati.

## Floydii in drugi uporabniki starega updaterja

Po objavi **0.7.131** naj popravljeno verzijo enkrat ročno prenesejo in namestijo z GitHuba. Sedanji 0.7.127 se ne more sam popraviti prek prenosa, ki ga zavrne. Tudi sedanji 0.7.130 vsebuje isto prepoved preusmeritev.

Naslednje posodobitve bo izvedel popravljeni updater v 0.7.131.

## Oznake iger

Po dogovoru je vseh **238 igralnih profilov** označenih kot `tested`. Spremenjene so oznake v katalogu; nastavitve povezovanja, poti, argumenti, shranjene igre in obstoječi Longbow popravki ostajajo enaki. Pet profilov emulatorjev ohrani svoje dosedanje oznake.

## Preverjanje

```text
npm run check:updater
npm run check:ci
```

`check:updater` na Windows uporablja `powershell.exe`, na Linux pa `pwsh`. Za drug interpreter lahko nastaviš `GNH_POWERSHELL`. Javni GitHub CI izvede celotno skupino preverjanj; lokalni projekt ima svoj obstoječi nabor gradbenih skript.

Pri pripravi so bili uspešni celoten javni `check:ci`, lokalni build, preverjanje nespremenjenih nastavitev vseh profilov ter pravi prenos objavljenega EXE-ja 0.7.130 z GitHuba z ujemajočim SHA-256. Ta EXE je bil samo prenesen in preverjen. Windows namestitveni paket 0.7.131 je treba še zgraditi po zgornjem postopku.
