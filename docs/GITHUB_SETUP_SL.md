# Prva objava GNH na GitHub

## 1. Uporabi čisto mapo

Ta paket je **celoten izvorni projekt**, ne popravek za prepis čez delovno mapo.
Razpakiraj ga v novo mapo. Objavi vsebino mape `GNH`, skupaj s `.github`, `.cargo`,
izvornimi projekti in licencami. Osebnih nastavitev, dnevnikov, iger,
`node_modules`, `target`, `dist` in že zgrajenih EXE/DLL datotek ne dodajaj.

Lastna koda ima licenco **MIT**. MIT je odprtokodna licenca in dovoljuje uporabo,
spreminjanje ter distribucijo. Licence tujih komponent se ohranijo ločeno.
Sama izbira licence ali objava na GitHub še ne zagotavlja odobritve podpisovanja.

## 2. Najlažje: GitHub Desktop

1. Namesti GitHub Desktop in se prijavi s svojim računom.
2. Izberi **File → New repository**; ime je lahko `GNH`.
3. V mapo novega repozitorija kopiraj vsebino priložene mape `GNH`, tudi skrite
   konfiguracijske mape. Ne ustvarjaj dodatnega nivoja `GNH/GNH` v repozitoriju.
4. Preglej seznam datotek in ustvari prvi commit: `Publish GNH 0.7.120 source`.
5. Klikni **Publish repository** in odstrani kljukico **Keep this code private**.
6. Na GitHub preveri, da se README prikazuje in da sta licenci ter `.github/workflows`
   res objavljeni. Opis in topics imaš pripravljene v `REPO_DESCRIPTION.txt`.

Če GitHub ob ustvarjanju ponudi svoj README ali licenco, ju ne dodajaj še enkrat.
Račun in repozitorij ustvari pod svojim dejanskim GitHub imenom.

## 3. Alternativa: ukazna vrstica

V mapi s projektom zaženi vsak ukaz posebej:

```sh
git init -b main
git add .
git status --short
git commit -m "Publish GNH 0.7.120 source"
```

Na GitHub ustvari prazen **Public** repozitorij. Nato uporabi točna ukaza za
`git remote add origin ...` in `git push -u origin main`, ki ju pokaže GitHub.
V ukaze ne zapisuj osebnega dostopnega žetona. Uporabi GitHub Desktop ali običajno
Git prijavo. Če imaš že svoj Git repozitorij, ohrani njegovo zgodovino.

## 4. Preveri gradnjo in prvo izdajo

Po objavi odpri **Actions** in preveri samodejni **CI**. Nato izberi
**Windows build (unsigned) → Run workflow** na veji `main`. Uspešen zagon ustvari
ZIP v razdelku Artifacts na dnu zagona. Prenesi ga in preizkusi installer.

Za prvo izdajo izberi **Releases → Draft a new release**, oznako `v0.7.120` in
ustrezni commit. Uporabi `docs/RELEASE_TEMPLATE.md`; relativne povezave do politike
in zasebnosti zamenjaj z dejanskima povezavama repozitorija. Priloži installer,
SHA256SUMS, obvestila in vse izvorne arhive iz workflow artefakta. Samodejni
GitHub »Source code« arhiv ne vsebuje med gradnjo prenesenih tujih izvornih arhivov.
Za prvo izdajo pošteno napiši, da je nepodpisana.

V nastavitvah repozitorija vključi MFA za račun, zasebno prijavo ranljivosti in,
kjer je na voljo, zaščito glavne veje s pregledi/CI. V `.github/CODEOWNERS` dodaj
svoj pravi GitHub račun. `CODE_SIGNING.md` pred prijavo dopolni z dejanskimi računi
za razvoj, pregled in ročno odobritev podpisovanja. Ne dodajaj izmišljenih oseb.

## 5. Vloga za brezplačno podpisovanje

Preberi `docs/SIGNPATH_APPLICATION.md` in [pogoje](https://signpath.org/terms).
Prijavo oddaš na [signpath.org/apply](https://signpath.org/apply). Priloži povezave
do javnega repozitorija, izdaje, domače strani/foruma, funkcionalnosti, licence,
politike podpisovanja in zasebnosti. Opis za obrazec je že pripravljen.

Ponudnik preveri projekt in njegovo prepoznavnost. Odprta koda sama po sebi še
ni zagotovilo odobritve. Trenutni workflow nima podpisnih skrivnosti in ničesar
sam ne oddaja v podpis. Po odobritvi je treba nastaviti podpisovanje lastnih
pomožnih EXE/DLL datotek **pred vgradnjo**, nato aplikacije ter installerja in
uninstallerja. Začetni primer v `docs/examples` obravnava samo glavni EXE.

To ne podpiše Rustovih razvojnih proc-macro DLL datotek ali tujih modov v igrah.
Gradnje ne uporabljaj kot razloga za samodejno izklapljanje SAC/SmartScreen.
