# TypeScript 7.0.2 in orodja GNH

Razdelitev prevajalnika in klasičnega API-ja je bila uvedena pri GNH **0.7.130** in je vključena v trenutni **0.7.133**. Za že posodobljeni projekt ne uporabljaj ponovno starega popravka; namesti odvisnosti iz trenutnega lockfile z `npm ci`.

## Zakaj sta nameščena dva paketa

- `typescript` **7.0.2** zagotavlja ukaz `tsc` za preverjanje in gradnjo aplikacije.
- `@typescript/typescript6` **6.0.2** zagotavlja klasični JavaScript API za obstoječa preverjanja v mapi `tools`. Trenutni javni `package-lock.json` za ta API zaklene TypeScript **6.0.2**; lokalni paket lahko vsebuje drugo združljivo zaklenjeno različico 6.x.
- Orodja dostopajo do klasičnega API-ja prek skupne datoteke `tools/typescript-api.cjs`. Tako klici `createSourceFile` in `transpileModule` delujejo tudi po prehodu glavnega prevajalnika na TypeScript 7.
- `npm run check:typescript` preveri nameščeni različici, dejanski ukaz `tsc` in uporabo klasičnega API-ja. Ta preizkus se izvede tudi na začetku `npm run build`.

V testnem okolju za preverjanje dodatnih iger so deklarirane spremenljivke, ki jih prava aplikacija že ima. S tem preverjanje deluje tudi ob strogem JavaScript načinu, ki ga ustvari novejši klasični API. Preverjanja ostanejo vključena.

Uradna razlaga sočasne uporabe prevajalnika 7 in klasičnega API-ja 6: [Microsoft: Announcing TypeScript 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/).

## Namestitev popravka

Uporabi trenutni skupni paket **0.7.133**, ki ustreza tvojemu projektu: `LOCAL` za lokalni projekt in `GITHUB` za javni repozitorij. Vsebino mape `patch` kopiraj v koren projekta ter ohrani podmape. Za že posodobljeni projekt je dovolj `npm ci`; ločen stari TypeScript popravek ni potreben.

`package.json`, `package-lock.json` in spremenjena orodja posodobi skupaj. Stari `node_modules` sam po sebi ne vsebuje novega API paketa.

## Lokalno preverjanje

V korenu projekta zaženi:

```text
npm ci
npm run check:typescript
npm run build
```

`build-installer_helper.bat` že izvede `npm ci`; če uporabljaš ta skript, lahko gradnjo zaženeš po običajnem postopku. Pred uporabo starega `build-portable_helper.bat` najprej ročno izvedi `npm ci` v korenu projekta.

V javnem projektu celotno skupino preverjanj zaženeš z:

```text
npm run check:ci
```

Lokalni projekt in javni repozitorij imata različna nabora razvojnih skript. Za lokalni projekt uporabi njegov obstoječi postopek gradnje.

## Posodobitev GitHuba

1. Vse datoteke iz mape `patch` paketa `GITHUB` naloži v eno vejo in en pull request. Ohrani njihove poti.
2. Počakaj na uspešna preverjanja. GitHub Actions sam izvede `npm ci`.
3. Združi pull request v `main` in nato zaženi `Windows build (unsigned)` za `main`.
4. Stari Dependabot pull request za isto nadgradnjo TypeScripta je po združitvi odveč; lahko ga zapreš. Te nadgradnje ni treba posebej združiti še enkrat.

## Preverjeno pri pripravi

Uspešno so bili izvedeni celoten javni `npm run check:ci`, lokalna gradnja, gradnja spletnega dela Relay Hosta in zbiranje licenc brez manjkajočih obvestil. Dejanski Windows EXE oziroma namestitveni paket NSIS v tem okolju ni bil zgrajen; ta korak izvede Windows gradnja na GitHubu ali tvoja lokalna gradnja na Windows.
