# Posodobitve GNH na GitHubu

Trenutna izvorna različica je **0.7.165**. Repozitorij je že javen na
[Siljo1/GNH---Game-Network-Helper](https://github.com/Siljo1/GNH---Game-Network-Helper).

## Posodobitev obstoječega projekta

Najprej lokalno zgradi aplikacijo in preizkusi spremenjene igre. Nato vse datoteke
iste posodobitve prenesi skupaj v eno vejo/pull request. GitHub CI preverja stanje
celotnega commita, zato delni prenosi lahko začasno povzročijo manjkajoče skripte,
neujemanje različic ali manjkajoče datoteke.

Datoteke iz paketa **LOCAL** razširi neposredno v lokalni projekt 0.7.164.
Datoteke iz paketa **GITHUB** razširi v koren javnega projekta 0.7.149.
Paket ohrani popravek za Daikatano iz veje main. Za običajno gradnjo GNH
uporabi obstoječi postopek. Pogon ZHR je na strežniku in se prenaša z gumbom
Patch. [Ločena gradnja pogona](../tools/gnh-lan/README.md) je potrebna samo
ob njegovi posodobitvi.

Najlažje je z GitHub Desktop: v lokalni kopiji zamenjaj datoteke, preglej spremembe,
ustvari commit in ga pošlji na svojo vejo. V spletnem GitHub urejevalniku lahko
v **Add file → Upload files** povlečeš več datotek in map hkrati. Zaščiteni `main`
posodobi prek pull requesta; zaščite zaradi običajnega popravka ni treba izklapljati.

Preveri usklajene različice v root in Relay Host `package.json`/lockfile,
`Cargo.toml`/lockfile ter Tauri metapodatkih. Uporabi `npm ci`; odvisnosti namesti
iz pripadajočih lockfile datotek. Ne objavljaj osebnega `config.json`, dnevnikov,
iger, `node_modules`, `target`, `dist` ali zgrajenih EXE/DLL med izvorno kodo.

## CI, Windows build in izdaja

1. Počakaj na uspešen **CI** in združi pull request v `main`.
2. Za aplikacijsko posodobitev odpri **Actions → Windows build (unsigned) →
   Run workflow**, izberi `main` in zaženi gradnjo.
3. Iz uspešnega zagona prenesi **Artifacts** ZIP in na Windows preizkusi installer.
4. V **Releases → Draft a new release** uporabi oznako `0.7.165` in commit, iz
   katerega je bil installer dejansko zgrajen. Prilagodi [predlogo](RELEASE_TEMPLATE.md).
5. Priloži installer in celoten distribucijski paket z obvestili, viri odvisnosti
   ter kontrolnimi vsotami. Samodejni GitHub »Source code« arhiv ne vsebuje vseh
   tujih izvornih arhivov, prenesenih med gradnjo.
6. V obstoječem admin obrazcu posodobi GNH update manifest z neposrednim URL-jem
   novega GitHub Release installerja in njegovim SHA-256. Prenosi ostanejo na GitHubu.

Uporabniki s starim downloaderjem, ki zavrača preusmeritve, po objavi enkrat
ročno namestijo novo različico. Namestitev starega 0.7.130 tega ne odpravi;
[popravek](UPDATER_0.7.131_SL.md) je vključen od 0.7.131 naprej.

## Če projekt objavljaš prvič

Uporabi celoten čist izvorni projekt z licencami in podmapami. V GitHub Desktop
ustvari repozitorij iz te mape in ga objavi kot **Public**. Pri ukazni vrstici
uporabi običajno prijavo v Git in preglej `git status` pred commitom. Obstoječemu
repozitoriju ohrani zgodovino; ne ustvarjaj dodatnega nivoja `GNH/GNH`.

## Podpisovanje

Vzdrževalec je prijavo za SignPath Foundation že oddal. Odobritev in podpisna
integracija še nista potrjeni, zato trenutni workflow gradi **unsigned** artefakte.
Povezave in projektni opis so v [pregledu prijave](SIGNPATH_APPLICATION_READY.md).

Računi z dostopom do kode ali podpisovanja morajo uporabljati MFA. V zaščiti
glavne veje izberi dejanski `source-checks` med zahtevanimi preverjanji. Zunanje
prispevke pregleda vzdrževalec; projekt ne trdi, da ima neodvisnega drugega pregledovalca.
Po odobritvi nastavi podpisovanje po [politiki](../CODE_SIGNING.md).
