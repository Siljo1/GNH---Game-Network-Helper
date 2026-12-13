> Historical preparation record for 0.7.120. Current source and instructions: [README](../README.md), [Build](BUILDING.md), [Validation](VALIDATION.md).

# Validation — GNH 0.7.120

Date: 2026-12-03. Base: supplied `gnh(9).zip` (0.7.119).
HOST launch/path input: supplied `config(4).json`.

Passed checks:

- TypeScript and Vite production build (`npm run build`).
- Catalog/default consistency (`npm run check:games`): 235 profiles and
  174 native modules; frontend and native default JSON match.
- Executed the actual forum resolver for 233 named game/emulator profiles,
  87 embedded DOSBox profiles and the shared Settlers III mapping. All named
  profiles resolve to thread URLs. Custom/unknown profile category fallbacks
  remain valid. No live page-content audit was required to apply the supplied URLs.
- Executed actual HOST/JOIN config resolvers over 255 argument-mode combinations
  across all 235 profiles. HOST arguments and mode choices match the supplied
  HOST config; all pre-existing JOIN argument values and JOIN dedicated choices
  are preserved. Recognized executable/ISO/server paths match the supplied file.
- `npm run check:game-additions`: in-game and dedicated launch behavior,
  dedicated detection and room mode adoption, role isolation and routing.
  Terraria's generic in-game test now explicitly selects in-game HOST; the
  separate dedicated test checks the newly imported default and exact arguments.
- `npm run check:prey`: confirmed status, ChairManager launch path,
  plain launches, role settings, no fictitious dedicated process and scoped links.
- `npm run check:bomber-minecraft`: mixed ports, role isolation, Java dispatch
  with the imported memory-only arguments, launcher separation and Elraro modes.
- `npm run check:new-games` and `npm run check:profile-cleanup`: existing confirmed
  profiles, OpenClonk behavior, explicit GGC2 patching and profile retirement.
- `npm run check:server-presets`: real DOM editor, per-game saved presets,
  selection, reload, editing and failed-write rollback. JSDOM supplied by the
  validation environment; application dependencies were not changed.
- `npm run check:room-profile`: room-code selection and fixed-port contracts.
- Windows x64 Rust metadata compilation with `cargo check --offline --locked
  --target x86_64-pc-windows-msvc --bin GNH-Pcem-Helper`. A separate Linux
  staging build/resource adapter was used; production `build.rs` is unchanged.
- npm/Cargo dependency versions and checksums are unchanged. Only the root
  application version advanced to 0.7.120. Imported maps exclude empty/retired
  profile keys and the user's room code/nickname.

This environment did not link a Windows installer or launch actual Windows games.
The Prey TESTED marker records the user's successful two-PC play and paired
GNH payload logs, rather than a new runtime test performed here.
