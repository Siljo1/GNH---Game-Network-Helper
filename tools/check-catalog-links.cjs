'use strict';
// Run the real game card and its listeners with Tauri IPC captured by the fixture.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const ts = require('./typescript-api.cjs');
const { fixture, ui } = require('./check-game-additions.cjs');
const src = file => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
const source = src('main.ts');
const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
const { context: c, el, calls } = fixture('borderlands');
const footer = source.match(/<div class="game-info-footer">[\s\S]*?<\/div>/)[0];
const { window } = new JSDOM(footer);
for (const button of window.document.querySelectorAll('button')) el[button.id] = button;
const functions = new Set([
  'refreshGameInfo', 'refreshGameHelp', 'setServerListButton', 'setEngineModButton',
  'setExtraGameLinkButton', 'setMelonLoaderButton', 'gameStoreLinkForDirect', 'setStoreButton',
  'gameProtocolLabel', 'shortProfileDescription', 'pcGamingWikiUrl', 'dosboxReferenceLabel',
  'allGlobalGameSearchResults', 'directGameEntries', 'directProfileSortName', 'autoJoinCatalogs',
]);
const constants = new Set(['directStoreAliases', 'pcGamingWikiSearchNames', 'emulatorDescriptions',
  'nfsSeriesOrder', 'dungeonKeeperSeriesOrder', 'jediSeriesOrder', 'gtaConnectedSeriesOrder']);
const code = ast.statements.filter(node =>
  (ts.isFunctionDeclaration(node) && functions.has(node.name?.text))
  || (ts.isVariableStatement(node) && node.declarationList.declarations.some(d => constants.has(d.name.getText(ast))))
  || (ts.isExpressionStatement(node) && /^el\.(gameHelpBtn|engineModBtn|extraGameLinkBtn|storeBtn)\.addEventListener\(/.test(node.getText(ast)))
).map(node => node.getText(ast)).join('\n');
const compile = s => ts.transpileModule(s, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
} }).outputText;
const forum = { exports: {} };
vm.runInNewContext(compile(src('forum-help.ts')), forum);
Object.assign(c, { URL, forumHelpUrl: forum.exports.forumHelpUrl, refreshGameVisual() {}, setDosboxGameVisualSizing() {} });
vm.runInContext(compile(code), c);

function show(id) {
  el.directProfile.value = id;
  c.refreshGameInfo();
  assert.equal(el.gameInfoTitle.textContent, ui.profiles[id].name);
}
function click(button, url) {
  const count = calls.length;
  assert.equal(button.hidden, !url);
  button.click();
  assert.equal(calls.length, count + (url ? 1 : 0));
  if (url) {
    assert.equal(calls.at(-1).method, 'open_external_url');
    assert.equal(calls.at(-1).args.url, url);
  }
}
for (const [id, thread] of Object.entries({
  borderlands_pre_sequel: 'guide-borderlands-the-pre-sequel.954',
  openkeeper: 'guide-dungeon-keeper-ii-openkeeper.978',
  soldat: 'guide-soldat.980',
  opensoldat: 'guide-opensoldat.979',
  midnight_club_la: 'guide-midnight-club-los-angeles.977',
  red_alert3: 'guide-command-conquer-red-alert-3.976',
  cnc_generals_zero_hour_remastered: 'guide-command-conquer-generals-zero-hour-remastered.975',
  borderlands: 'guide-borderlands.955',
  borderlands_2: 'guide-borderlands-2.956',
  borderlands_3: 'guide-borderlands-3.957',
})) {
  show(id);
  click(el.gameHelpBtn, 'https://www.siljo-planet.net/thread/' + thread);
}
for (const [id, thumb, store, mod, wiki] of [
  ['cnc_generals_zero_hour_remastered','ZHRemastered','store.steampowered.com','commandcenter.uk','www.pcgamingwiki.com'],
  ['red_alert3','ra3','store.steampowered.com','github.com','www.pcgamingwiki.com'],
  ['midnight_club_la','mcla','www.rockstargames.com','github.com','en.wikipedia.org'],
  ['soldat','soldat','www.soldat.pl',null,'www.pcgamingwiki.com'],
  ['opensoldat','opensoldat','github.com'],
  ['openkeeper','dk2openkeeper','www.gog.com','github.com','www.pcgamingwiki.com'],
]) {
  show(id);
  assert.equal(c.gameThumbUrl(id),'https://www.siljo-planet.net/ab/public/assets/game_thumbs/gnh/'+thumb+'.webp');
  assert.equal(new URL(c.gameStoreLinkForDirect(id).url).hostname,store);
  click(el.storeBtn,c.gameStoreLinkForDirect(id).url);
  if (id === 'red_alert3') {
    assert.equal(c.assets.directEngineModLinks[id].url,'https://github.com/MahBoiDeveloper/RedAlert3World');
    assert.match(ui.defaultConfig.direct_game_executables[id],/RA3[\\]RA3[.]exe$/i);
  }
  if (mod) assert.equal(new URL(c.assets.directEngineModLinks[id].url).hostname,mod);
  click(el.engineModBtn,mod && c.assets.directEngineModLinks[id].url);
  assert.equal(el.pcGamingWikiBtn.hidden,!wiki);
  if (wiki) assert.equal(new URL(el.pcGamingWikiBtn.dataset.url).hostname,wiki);
}
const titles = {
  borderlands: 'Borderlands (Classic)', claw: 'Captain Claw', forsaken: 'Forsaken',
  half_life: 'Half-Life', half_life_blue_shift: 'Half-Life: Blue Shift',
  half_life_opposing_force: 'Half-Life: Opposing Force', quake2: 'Quake II',
  rollercoaster_tycoon_2: 'RollerCoaster Tycoon 2', simcity_4: 'SimCity 4',
  tribes: 'Starsiege: Tribes 1', tribes2: 'Starsiege: Tribes 2',
  morrowind_tes3mp: 'The Elder Scrolls III: Morrowind', simpsons_hit_and_run: 'The Simpsons: Hit & Run',
  openttd: 'Transport Tycoon Deluxe', rtcw: 'Wolfenstein - Return to Castle', wolf_et: 'Wolfenstein: Enemy Territory',
};
const results = c.allGlobalGameSearchResults();
const rooms = c.autoJoinCatalogs().windows;
for (const [id, title] of Object.entries(titles)) {
  const f = fixture(id);
  const old = ui.profiles[id].legacyName;
  assert.ok(old, id);
  const saved = { ...f.context.config, game_name: old, direct_profile: id, app_mode: 'direct_game' };
  f.context.configToForm(saved);
  assert.equal(f.el.gameName.value, title, id);
  f.context.configToForm({ ...saved, game_name: 'My room' });
  assert.equal(f.el.gameName.value, 'My room', id);
  assert.equal(rooms.find(game => game.key === id).legacyName, old);
  assert.ok(results.some(row => row.name === title && row.searchText.includes(old.toLocaleLowerCase())));
  show(id);
  assert.equal(el.gameInfoTitle.textContent, title);
  if (id.startsWith('half_life')) {
    assert.doesNotMatch(el.gameInfoDescription.textContent + ui.profiles[id].note, /xash3d/i);
    assert.match(ui.defaultConfig.direct_game_executables[id], /xash3d\.exe$/i);
    click(el.engineModBtn, 'https://github.com/fwgs/xash3d-fwgs');
  }
}
show('zero_ad');
assert.equal(el.storeBtn.textContent, 'Project ↗');
click(el.storeBtn, 'https://play0ad.com/download/');

// Reuse the same buttons so a stale secondary URL or hidden action fails the test.
for (const [id, primary, secondary] of [
  ['claw', 'https://captainclaw.net/en/downloads.html'],
  ['guns_gore_cannoli_2', 'https://github.com/ggc2-lan-dev/ggc2-lanmodule', 'https://github.com/BepInEx/BepInEx'],
  ['diablo_first_person', 'https://drelvak.pages.dev/diablo-first-person/'],
  ['devilutionx', 'https://github.com/diasurgical/devilutionx'],
  ['nfs2', 'https://github.com/zaps166/NFSIISE'],
  ['nfs3', 'https://veg.by/en/projects/nfs3/'],
  ['nfs_high_stakes', 'https://veg.by/en/projects/nfs4/'],
  ['nfs_porsche', 'https://community.pcgamingwiki.com/files/file/2708-veroks-verokster-need-for-speed-v-porsche-unleashed-patch-v106/', 'https://silentsblog.com/mods/need-for-speed-porsche-unleashed/'],
  ['nfs_underground', 'https://github.com/HarpyWar/nfsuserver'],
  ['nolf', 'https://haekb.itch.io/nolf-modernizer'],
  ['nolf2', 'https://haekb.itch.io/nolf2-modernizer', 'https://community.pcgamingwiki.com/files/file/701-no-one-lives-forever-2-multiplayer-for-nolf-2-package_online_1_3/'],
  ['minecraft_java'],
  ['quake3', 'https://ioquake3.org/'],
]) {
  show(id);
  click(el.engineModBtn, primary);
  click(el.extraGameLinkBtn, secondary);
  assert.equal(el.ggc2PatchBtn.hidden, id !== 'guns_gore_cannoli_2');
}
window.close();
console.log('PASS: 16 renamed profiles, legacy room titles, custom names, ten guides, project/mod clicks and hidden actions.');
