# Posodobitve z GitHuba — vključeno v GNH 0.7.133

Popravek je bil uveden v 0.7.131 in je že del skupne različice **0.7.133**.
Ločene stare izdaje ali izvornega popravka 0.7.131 ni treba nameščati.

## Vzrok in popravek

Downloader do vključno 0.7.130 zavrača preusmeritve (`MaximumRedirection 0`).
GitHub povezavo do Release asseta običajno preusmeri na strežnik z datotekami,
zato preverjanje verzije lahko uspe, prenos pa odpove z `MaximumRedirectExceeded`.

Popravljeni downloader sledi največ petim preusmeritvam, preveri vsak naslov,
ohrani HTTPS, zavrne zanke in odstrani nedokončan prenos. SHA-256 in preverjanje
NSIS installerja ostaneta pred namestitvijo. HTTP je dovoljen samo za lokalne
avtomatizirane preizkuse, ki se že začnejo na localhostu.

## Uporabniki starega updaterja

Po objavi novega installerja ga enkrat ročno prenesi z
[GitHub Releases](https://github.com/Siljo1/GNH---Game-Network-Helper/releases/latest)
in namesti. Za obravnavano posodobitev uporabi **0.7.133**, ko je objavljen.
Če je zadnja objavljena izdaja še 0.7.130, ta ne vsebuje popravka. Stari updater
se prek prenosa, ki ga zavrne, ne more popraviti sam.

## Gradnja in objava

Uporabi skupni izvorni paket 0.7.133 za svoj projekt; datoteke iz `patch/`
kopiraj v koren in ohrani podmape. Izvedi `npm ci` in običajni build. Na GitHub
naloži vse spremembe skupaj, počakaj na CI in za `main` zaženi
**Windows build (unsigned)**. Objavi installer iz dejanskega uspešnega zagona.
Postopek je opisan v [GitHub navodilih](GITHUB_SETUP_SL.md).

V obstoječem admin obrazcu uporabi neposredni URL novega GitHub Release asseta
in **SHA-256 tega novega installerja**. Manifest lahko ostane na dosedanjem
naslovu na strani. Installerji se še naprej prenašajo z GitHuba.

## Preverjanje

`npm run check:updater` preveri preusmeritve, omejitve, zanke, napačne naslove,
delne prenose in poti s presledki. Na Windows uporabi `powershell.exe`, na Linux
`pwsh`; interpreter lahko izbereš z `GNH_POWERSHELL`. Ukaz je vključen v
`npm run check:ci`. Za preverjanje prav Windows PowerShell interpreterja ga
izvedi tudi na Windows. Glej [gradnjo](BUILDING.md) in [validacijo](VALIDATION.md).
