"use strict";

// Siljo GTA III Free Roam v4
// Stable extras only: HUD panels, garage, K/D, goto, race, DM.
// No custom traffic/NPC synchronization.

const PORTLAND_SPAWN = new Vec3(-362.94, 239.359, 60.654);
const DM_POSITIONS = [
    new Vec3(-362.94, 239.359, 61.8),
    new Vec3(-350.50, 239.359, 61.8),
    new Vec3(-375.50, 239.359, 61.8),
    new Vec3(-362.94, 252.000, 61.8),
    new Vec3(-362.94, 226.500, 61.8)
];

const stats = {};
const dmPlayers = {};
const skinCycleState = {};


// Persistent race routes. Stored server-side inside this resource.
const RACE_DB_FILE = "race_routes.json";
let savedRaceRoutes = {};


const RESERVED_RACE_COMMANDS = {
    race:true, race25:true, race50:true, race100:true, raceauto:true,
    races:true, myraces:true, racesave:true, racedelete:true,
    racerecord:true, racestop:true, raceclear:true, raceplay:true
};

function cleanRaceToken(value, fallback) {
    let s = String(value || "").toLowerCase();
    s = s.replace(/[^a-z0-9]+/g, "_");
    s = s.replace(/^_+|_+$/g, "");
    if (!s) s = fallback || "";
    if (s.length > 24) s = s.substring(0, 24);
    return s;
}

function routeOwnerKey(client) {
    return cleanRaceToken(client ? client.name : "", "player");
}

function getRaceUsername(client) {
    return String(client ? client.name : "player");
}

function baseRouteCommand(publicUsername, routeName) {
    let owner = cleanRaceToken(publicUsername, "");
    let name = cleanRaceToken(routeName, "");

    if (!owner)
        return "";

    let cmd = "race" + owner + (name ? "_" + name : "");
    if (RESERVED_RACE_COMMANDS[cmd]) cmd += "_track";
    return cmd;
}

function routeDisplayName(route) {
    if (!route) return "race";
    return route.name ? route.owner + " / " + route.name : route.owner;
}

function persistRaceDatabase() {
    try {
        saveTextFile(RACE_DB_FILE, JSON.stringify({version:1, routes:savedRaceRoutes}));
        return true;
    } catch (e) {
        console.log("[races] save failed: " + e);
        return false;
    }
}

function validateStoredRoute(route) {
    if (!route || typeof route !== "object") return false;
    if (typeof route.command !== "string" || !route.command) return false;
    if (typeof route.owner !== "string" || !route.owner) return false;
    if (!Array.isArray(route.points) || route.points.length < 2 || route.points.length > 1000) return false;

    for (let i = 0; i < route.points.length; i++) {
        let p = route.points[i];
        if (!Array.isArray(p) || p.length < 3) return false;
        let x = Number(p[0]), y = Number(p[1]), z = Number(p[2]);
        if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return false;
        if (Math.abs(x) > 5000 || Math.abs(y) > 5000 || z < -300 || z > 1500) return false;
    }
    return true;
}

function sendSavedRace(client, command) {
    let route = savedRaceRoutes[command];
    if (!route) {
        messageClient("Race route not found: /" + command, client, COLOUR_RED);
        return;
    }

    triggerNetworkEvent(
        "freeroam:serverRaceData",
        client,
        route.command,
        routeDisplayName(route),
        JSON.stringify(route.points)
    );
}

function registerSavedRaceCommand(command) {
    let route = savedRaceRoutes[command];
    if (!route) return;

    addCommandHandler(command, function(cmd, args, client) {
        sendSavedRace(client, command);
    }, true);
}

function loadRaceDatabase() {
    savedRaceRoutes = {};

    try {
        let raw = loadTextFile(RACE_DB_FILE);
        if (raw !== null && String(raw).trim().length > 0) {
            let parsed = JSON.parse(raw);
            let routes = parsed && parsed.routes ? parsed.routes : {};

            for (let key in routes) {
                let route = routes[key];
                if (!validateStoredRoute(route)) continue;
                route.command = cleanRaceToken(route.command, "");
                if (!route.command || RESERVED_RACE_COMMANDS[route.command]) continue;

                // v26 compatibility: old routes used GTAC name as both owner
                // and public race name. Preserve them and create a hidden key.
                route.owner = String(route.owner || "player");
                route.ownerKey = cleanRaceToken(route.ownerKey || route.owner, "player");
                route.name = cleanRaceToken(route.name || "", "");

                savedRaceRoutes[route.command] = route;
            }
        }
    } catch (e) {
        console.log("[races] load failed, starting empty: " + e);
        savedRaceRoutes = {};
    }

    for (let command in savedRaceRoutes)
        registerSavedRaceCommand(command);

    // Also creates the file on a fresh install when saveTextFile supports creation.
    persistRaceDatabase();
    console.log("[races] loaded " + Object.keys(savedRaceRoutes).length + " saved route(s)");
}

function allocateRouteCommand(publicUsername, routeName) {
    let base = baseRouteCommand(publicUsername, routeName);
    if (!base) return "";

    let cmd = base;
    let n = 2;

    // Never overwrite an existing saved route, even if it belongs to the same user.
    while (savedRaceRoutes[cmd]) {
        cmd = base + "_" + n;
        n++;
    }

    return cmd;
}

function listRaceRoutes(client, page, mineOnly) {
    let keys = [];
    let myOwnerKey = routeOwnerKey(client);

    for (let key in savedRaceRoutes) {
        let route = savedRaceRoutes[key];
        let routeKey = cleanRaceToken(route.ownerKey || route.owner || "", "player");

        if (mineOnly && routeKey !== myOwnerKey) continue;
        keys.push(key);
    }

    keys.sort();
    let perPage = 10;
    let pages = Math.max(1, Math.ceil(keys.length / perPage));
    page = parseInt(page, 10);
    if (isNaN(page) || page < 1) page = 1;
    if (page > pages) page = pages;

    let lines = [];
    if (keys.length === 0) {
        lines.push(mineOnly ? "You have no saved races." : "No saved races yet.");
        lines.push("Record one: /racerecord -> drive -> /racestop");
        lines.push("Then: /racesave [name]");
    } else {
        let start = (page - 1) * perPage;
        let end = Math.min(keys.length, start + perPage);
        for (let i = start; i < end; i++) {
            let route = savedRaceRoutes[keys[i]];
            lines.push(
                "/" + route.command + "  [" + route.points.length + " CP]  by " +
                route.owner + (route.name ? " / " + route.name : "")
            );
        }
        lines.push("Page " + page + "/" + pages + " - /races <page>");
    }

    showPanel(client, mineOnly ? "MY SAVED RACES" : "AVAILABLE RACES", lines);
}

function getRandomSkinIII() {
    let skin = Math.floor(Math.random() * 78);
    if (skin >= 26) skin += 4;
    return skin;
}


function changeSkin(client, skin) {
    if (!client.player) return;

    // GTA III normal ped skin range used by this server.
    if (skin < 0 || skin > 81 || (skin >= 26 && skin <= 29)) {
        messageClient("Invalid GTA III skin ID. Try /randomskin or /skins.", client, COLOUR_RED);
        return;
    }

    let p = client.player.position;
    let h = 0;

    try { h = client.player.heading; } catch (e) {}

    // Respawn exactly where the player is, with the requested model.
    // This is more reliable than changing model client-side on older GTAC builds.
    spawnPlayer(client, [p.x, p.y, p.z + 0.2], h, skin);
    fadeCamera(client, true);

    messageClient("Skin changed to ID " + skin + ".", client, COLOUR_GREEN);
}

function playerKey(client) {
    try { return client.name.toLowerCase(); } catch (e) {}
    try { return client.player.name.toLowerCase(); } catch (e) {}
    return "unknown";
}

function ensureStats(client) {
    const key = playerKey(client);
    if (!stats[key]) stats[key] = { name: client.name, kills: 0, deaths: 0 };
    stats[key].name = client.name;
    return stats[key];
}

function findClientByPed(ped) {
    const clients = getClients();
    for (let i = 0; i < clients.length; i++) {
        if (clients[i].player === ped) return clients[i];
    }
    return null;
}

function findClientByName(partial) {
    if (!partial) return null;
    partial = partial.toLowerCase();

    const clients = getClients();
    let exact = null;
    let partialMatch = null;

    for (let i = 0; i < clients.length; i++) {
        let name = clients[i].name.toLowerCase();
        if (name === partial) exact = clients[i];
        else if (name.indexOf(partial) !== -1 && !partialMatch) partialMatch = clients[i];
    }
    return exact || partialMatch;
}

function respawnPlayer(client) {
    if (server.game != GAME_GTA_III) return;

    if (dmPlayers[playerKey(client)]) {
        const p = DM_POSITIONS[Math.floor(Math.random() * DM_POSITIONS.length)];
        spawnPlayer(client, [p.x, p.y, p.z], 0, getRandomSkinIII());
        fadeCamera(client, true);
        setTimeout(() => giveHeavyWeapons(client), 500);
        return;
    }

    spawnPlayer(client, [PORTLAND_SPAWN.x, PORTLAND_SPAWN.y, PORTLAND_SPAWN.z], 0, getRandomSkinIII());
    fadeCamera(client, true);
}


function giveBasicWeapons(client) {
    if (!client || !client.player) return;

    try {
        client.player.giveWeapon(2, 150, true);   // Colt 45
        client.player.giveWeapon(3, 300, false);  // Uzi
        client.player.giveWeapon(4, 80, false);   // Shotgun
        client.player.giveWeapon(5, 250, false);  // AK-47
    } catch (e) {
        console.log("[weapons] basic loadout failed: " + e);
    }
}

function giveHeavyWeapons(client) {
    if (!client || !client.player) return;

    giveBasicWeapons(client);

    try {
        client.player.giveWeapon(6, 300, false);  // M16
        client.player.giveWeapon(7, 50, false);   // Sniper
        client.player.giveWeapon(8, 20, false);   // Rocket launcher
        client.player.giveWeapon(11, 25, false);  // Grenades
    } catch (e) {
        console.log("[weapons] heavy loadout failed: " + e);
    }
}


function nextValidSkin(current) {
    let skin = current + 1;

    if (skin > 81)
        skin = 0;

    if (skin >= 26 && skin <= 29)
        skin = 30;

    return skin;
}

function cycleSkin(client) {
    let key = playerKey(client);

    if (skinCycleState[key] === undefined)
        skinCycleState[key] = 0;
    else
        skinCycleState[key] = nextValidSkin(skinCycleState[key]);

    changeSkin(client, skinCycleState[key]);
}

function showPanel(client, title, lines) {
    triggerNetworkEvent("freeroam:panel", client, title, lines.join("\n"));
}

function showHelp(client) {
    showPanel(client, "www.siljo-planet.net - GTA III FREE ROAM", [
        "/weapons /heavy - weapon loadouts",
        "F4 - vehicle spawner menu (/vspawn)",
        "/garage - vehicle list",
        "/car <name> /randomcar /cars",
        "/fix /flip - vehicle tools",
        "/heal /armor /wanted",
        "/portland /staunton /shoreside",
        "/goto <player> - teleport to player",
        "/savepos /back",
        "/score - kills/deaths scoreboard",
        "/racerecord /racestop - record route locally",
        "/racesave [name] - save route permanently",
        "/races /myraces - list saved server races",
        "/race<launchername>[_name] - play a saved race",
        "/raceclear - clear current local recording",
        "/skin <id> /randomskin - change character skin",
        "F2 - next character skin",
        "/dm - enter deathmatch arena",
        "/leavedm - leave deathmatch",
        "/respawn",
        "F1 - open/close help"
    ]);
}

function showGarage(client) {
    showPanel(client, "GARAGE - /car <name>", [
        "Sport: banshee, infernus, cheetah, stinger",
        "Street: kuruma, sentinel, blista, manana",
        "Utility: patriot, bobcat, pony, mule, rumpo",
        "Service: police, ambulance, firetruck, taxi",
        "Big: bus, coach, flatbed, yankee, barracks",
        "Special: rhino, dodo, mrwhoopee, borgnine",
        "",
        "Examples:",
        "/car banshee",
        "/car police",
        "/randomcar",
        "/cars"
    ]);
}

function showScore(client) {
    let rows = [];
    for (let key in stats) {
        let s = stats[key];
        rows.push({ name: s.name, kills: s.kills, deaths: s.deaths });
    }

    rows.sort((a,b) => (b.kills - a.kills) || (a.deaths - b.deaths));

    let lines = [];
    if (rows.length === 0) lines.push("No scores yet.");
    for (let i = 0; i < rows.length && i < 12; i++) {
        lines.push((i+1) + ". " + rows[i].name + "   K:" + rows[i].kills + " D:" + rows[i].deaths);
    }

    showPanel(client, "SCOREBOARD", lines);
}

const vehicleNames = {
    landstalker:90,idaho:91,stinger:92,linerunner:93,perennial:94,sentinel:95,patriot:96,
    firetruck:97,trashmaster:98,stretch:99,manana:100,infernus:101,blista:102,pony:103,
    mule:104,cheetah:105,ambulance:106,fbi:107,moonbeam:108,esperanto:109,taxi:110,
    kuruma:111,bobcat:112,mrwhoopee:113,bf:114,police:116,enforcer:117,securicar:118,
    banshee:119,predator:120,bus:121,rhino:122,barracks:123,dodo:126,coach:127,cabbie:128,
    stallion:129,rumpo:130,bellyup:132,mrwongs:133,mafia:134,yardie:135,yakuza:136,
    diablo:137,columbian:138,hood:139,speeder:142,reefer:143,panlantic:144,flatbed:145,
    yankee:146,borgnine:147,toyota:148,ghost:149
};

const randomVehicleModels = [90,91,92,94,95,96,99,100,101,102,103,104,105,108,109,110,111,112,113,119,121,127,128,129,130,132,133,134,135,136,137,138,139,145,146,147,148,149];

function spawnVehicleNearPlayer(client, model) {
    if (!client.player) return;
    const p = client.player.position;
    gta.createVehicle(model, new Vec3(p.x + 5.0, p.y + 1.5, p.z + 1.0));
}

function spawnStarterVehicles() {
    gta.createVehicle(111, new Vec3(-366.94,239.359,62.654));
    gta.createVehicle(90,  new Vec3(-371.50,239.359,62.654));
    gta.createVehicle(95,  new Vec3(-376.00,239.359,62.654));
    gta.createVehicle(100, new Vec3(-380.50,239.359,62.654));
    gta.createVehicle(102, new Vec3(-385.00,239.359,62.654));
}

function spawnPickups() {
    const pickups = [
        [173,-360.0,245.0,60.7],[178,-358.5,245.0,60.7],[176,-357.0,245.0,60.7],
        [171,-355.5,245.0,60.7],[180,-354.0,245.0,60.7],[1362,-352.0,245.0,60.7],
        [1364,-350.5,245.0,60.7]
    ];
    for (let i=0;i<pickups.length;i++) {
        let a=pickups[i];
        let p=gta.createPickup(a[0],new Vec3(a[1],a[2],a[3]),2);
        addToWorld(p);
    }
}

bindEventHandler("OnResourceStart", thisResource, () => {
    loadRaceDatabase();

    if (server.game == GAME_GTA_III) {
        spawnStarterVehicles();
        spawnPickups();
    }
});

addEventHandler("OnPlayerJoined", (event, client) => {
    ensureStats(client);
    respawnPlayer(client);
    messageClient("Welcome to www.siljo-planet.net GTA III Free Roam! /help or F1", client, COLOUR_GREEN);
});

addEventHandler("OnPedWasted", (event, ped, attacker, weapon, piece) => {
    const victimClient = findClientByPed(ped);
    if (!victimClient) return;

    let victimStats = ensureStats(victimClient);
    victimStats.deaths++;

    let killerClient = null;
    const clients = getClients();

    for (let i=0;i<clients.length;i++) {
        try {
            if (clients[i].player === attacker) killerClient = clients[i];
            else if (attacker && attacker.driver === clients[i].player) killerClient = clients[i];
        } catch (e) {}
    }

    if (killerClient && killerClient !== victimClient) {
        ensureStats(killerClient).kills++;
        message(killerClient.name + " killed " + victimClient.name, COLOUR_YELLOW);
    }

    setTimeout(() => respawnPlayer(victimClient), 2000);
});

addCommandHandler("help",(c,a,cl)=>showHelp(cl));
addCommandHandler("garage",(c,a,cl)=>showGarage(cl));
addCommandHandler("score",(c,a,cl)=>showScore(cl));

addCommandHandler("respawn",(c,a,cl)=>{
    respawnPlayer(cl);
    messageClient("Respawned.",cl,COLOUR_GREEN);
});

addCommandHandler("weapons",(c,a,cl)=>{
    giveBasicWeapons(cl);
    messageClient("Basic weapons received.", cl, COLOUR_GREEN);
});

addCommandHandler("heavy",(c,a,cl)=>{
    giveHeavyWeapons(cl);
    messageClient("Heavy weapons received.", cl, COLOUR_YELLOW);
});

addCommandHandler("car",(c,args,cl)=>{
    let name=(args||"").trim().toLowerCase();
    if (!name) {
        messageClient("Usage: /car <name>. Type /garage for list.",cl,COLOUR_YELLOW);
        return;
    }
    if (vehicleNames[name]===undefined) {
        messageClient("Unknown vehicle. Type /garage.",cl,COLOUR_RED);
        return;
    }
    spawnVehicleNearPlayer(cl,vehicleNames[name]);
    messageClient("Spawned: "+name,cl,COLOUR_GREEN);
});

addCommandHandler("randomcar",(c,a,cl)=>{
    let model=randomVehicleModels[Math.floor(Math.random()*randomVehicleModels.length)];
    spawnVehicleNearPlayer(cl,model);
    messageClient("Random vehicle spawned.",cl,COLOUR_GREEN);
});

addCommandHandler("cars",(c,a,cl)=>{
    if(!cl.player)return;
    let p=cl.player.position;
    [[111,5],[95,10],[105,15],[119,20]].forEach(v=>gta.createVehicle(v[0],new Vec3(p.x+v[1],p.y,p.z+1.0)));
    messageClient("Car pack spawned.",cl,COLOUR_GREEN);
});

["fix","flip","heal","armor","wanted","savepos","back"].forEach(name=>{
    addCommandHandler(name,(c,a,cl)=>triggerNetworkEvent("freeroam:utility",cl,name));
});

addCommandHandler("portland",(c,a,cl)=>triggerNetworkEvent("freeroam:teleport",cl,-362.94,239.359,60.654));
addCommandHandler("staunton",(c,a,cl)=>triggerNetworkEvent("freeroam:teleport",cl,82.0,-855.0,14.5));
addCommandHandler("shoreside",(c,a,cl)=>triggerNetworkEvent("freeroam:teleport",cl,-1268.0,67.0,14.0));

addCommandHandler("goto",(c,args,cl)=>{
    let target=findClientByName((args||"").trim());
    if (!target || !target.player) {
        messageClient("Player not found. Usage: /goto <player>",cl,COLOUR_RED);
        return;
    }
    let p=target.player.position;
    triggerNetworkEvent("freeroam:teleport",cl,p.x+2.0,p.y,p.z+1.0);
    messageClient("Teleported to "+target.name,cl,COLOUR_GREEN);
});


addCommandHandler("skin",(c,args,cl)=>{
    let id=parseInt((args||"").trim(),10);

    if (isNaN(id)) {
        messageClient("Usage: /skin <id>  Example: /skin 31",cl,COLOUR_YELLOW);
        return;
    }

    changeSkin(cl,id);
});

addCommandHandler("randomskin",(c,a,cl)=>{
    changeSkin(cl,getRandomSkinIII());
});

addCommandHandler("skins",(c,a,cl)=>{
    showPanel(cl,"GTA III SKINS",[
        "Use /skin <id> to change character.",
        "Example: /skin 31",
        "Use /randomskin for a random model.",
        "",
        "This server uses GTA III pedestrian IDs 0-81",
        "with unavailable IDs 26-29 skipped."
    ]);
});

addCommandHandler("racerecord",(c,a,cl)=>{
    triggerNetworkEvent("freeroam:recordStart",cl);
});

addCommandHandler("racestop",(c,a,cl)=>{
    triggerNetworkEvent("freeroam:recordStop",cl);
});

addCommandHandler("raceclear",(c,a,cl)=>{
    triggerNetworkEvent("freeroam:recordClear",cl);
});

// Save the current client recording to the server. If no name is given,
// Siljo gets /racesiljo. With /racesave airport -> /racesiljo_airport.
addCommandHandler("racesave",(c,args,cl)=>{
    let requestedName = String(args || "").trim();
    triggerNetworkEvent("freeroam:requestRouteUpload",cl,requestedName);
});

addCommandHandler("races",(c,args,cl)=>{
    listRaceRoutes(cl, String(args || "").trim(), false);
});

addCommandHandler("myraces",(c,args,cl)=>{
    listRaceRoutes(cl, String(args || "").trim(), true);
});

// Generic fallback: /raceplay raceusername_trackname
addCommandHandler("raceplay",(c,args,cl)=>{
    let rawCommand = String(args || "").trim();
    if (rawCommand.charAt(0) === "/") rawCommand = rawCommand.substring(1);
    let command = cleanRaceToken(rawCommand, "");
    if (command && command.indexOf("race") !== 0) command = "race" + command;
    if (!command || !savedRaceRoutes[command]) {
        messageClient("Race not found. Type /races", cl, COLOUR_RED);
        return;
    }
    sendSavedRace(cl, command);
});

// Only the hidden GTAC owner key may delete a route.
// The public /username is display/command naming only.
addCommandHandler("racedelete",(c,args,cl)=>{
    let wanted = String(args || "").trim();
    let myOwnerKey = routeOwnerKey(cl);
    let found = null;

    if (!wanted) {
        messageClient(
            "Usage: /racedelete <route name or full race command>",
            cl,
            COLOUR_YELLOW
        );
        return;
    }

    let rawToken = wanted;
    if (rawToken.charAt(0) === "/")
        rawToken = rawToken.substring(1);

    let token = cleanRaceToken(rawToken, "");

    if (token.indexOf("race") === 0 && savedRaceRoutes[token]) {
        found = token;
    } else {
        for (let key in savedRaceRoutes) {
            let route = savedRaceRoutes[key];
            let routeKey = cleanRaceToken(route.ownerKey || route.owner || "", "player");
            if (routeKey !== myOwnerKey) continue;

            if (cleanRaceToken(route.name || "", "") === token ||
                cleanRaceToken(route.command || "", "") === token) {
                found = key;
                break;
            }
        }
    }

    if (!found || !savedRaceRoutes[found]) {
        messageClient("Your race was not found. Type /myraces", cl, COLOUR_RED);
        return;
    }

    let foundOwnerKey = cleanRaceToken(
        savedRaceRoutes[found].ownerKey || savedRaceRoutes[found].owner || "",
        "player"
    );

    if (foundOwnerKey !== myOwnerKey) {
        messageClient(
            "You can only delete races owned by your launcher username.",
            cl,
            COLOUR_RED
        );
        return;
    }

    try { removeCommandHandler(found); } catch (e) {}
    delete savedRaceRoutes[found];
    persistRaceDatabase();

    messageClient("Deleted saved race /" + found, cl, COLOUR_GREEN);
});

// Local/session route playback remains available.
addCommandHandler("race",(c,a,cl)=>{
    triggerNetworkEvent("freeroam:recordedRaceStart",cl,10);
});
addCommandHandler("race25",(c,a,cl)=>{
    triggerNetworkEvent("freeroam:recordedRaceStart",cl,25);
});
addCommandHandler("race50",(c,a,cl)=>{
    triggerNetworkEvent("freeroam:recordedRaceStart",cl,50);
});
addCommandHandler("race100",(c,a,cl)=>{
    triggerNetworkEvent("freeroam:recordedRaceStart",cl,100);
});
addCommandHandler("raceauto",(c,a,cl)=>{
    triggerNetworkEvent("freeroam:raceStart",cl,10);
});

addCommandHandler("dm",(c,a,cl)=>{
    dmPlayers[playerKey(cl)]=true;
    const p=DM_POSITIONS[Math.floor(Math.random()*DM_POSITIONS.length)];
    triggerNetworkEvent("freeroam:teleport",cl,p.x,p.y,p.z);
    setTimeout(()=>giveHeavyWeapons(cl),500);
    messageClient("Deathmatch arena joined. Use /leavedm to leave.",cl,COLOUR_YELLOW);
});

addCommandHandler("leavedm",(c,a,cl)=>{
    delete dmPlayers[playerKey(cl)];
    triggerNetworkEvent("freeroam:teleport",cl,PORTLAND_SPAWN.x,PORTLAND_SPAWN.y,PORTLAND_SPAWN.z);
    messageClient("Left deathmatch arena.",cl,COLOUR_GREEN);
});

// F1 is bound server-side for compatibility with this GTAC client build.
bindKey(SDLK_F1, KEYSTATE_DOWN, function(event, client) {
    triggerNetworkEvent("freeroam:toggleHelp", client);
});

bindKey(SDLK_F2, KEYSTATE_DOWN, function(event, client) {
    cycleSkin(client);
});


// Client uploads only simple JSON data; server validates every point before saving.
addNetworkHandler("freeroam:saveRouteUpload", function(client, requestedName, jsonPayload) {
    if (!client || !client.player) return;

    let payload = String(jsonPayload || "");
    if (!payload || payload.length > 200000) {
        messageClient("Race save failed: invalid or oversized route.", client, COLOUR_RED);
        return;
    }

    let rawPoints = null;
    try { rawPoints = JSON.parse(payload); }
    catch (e) {
        messageClient("Race save failed: invalid route data.", client, COLOUR_RED);
        return;
    }

    if (!Array.isArray(rawPoints) || rawPoints.length < 2 || rawPoints.length > 1000) {
        messageClient("Race save failed: route must contain 2-1000 checkpoints.", client, COLOUR_RED);
        return;
    }

    let points = [];
    for (let i = 0; i < rawPoints.length; i++) {
        let p = rawPoints[i];
        if (!Array.isArray(p) || p.length < 3) {
            messageClient("Race save failed: invalid checkpoint " + (i + 1), client, COLOUR_RED);
            return;
        }

        let x = Number(p[0]), y = Number(p[1]), z = Number(p[2]);
        if (!isFinite(x) || !isFinite(y) || !isFinite(z) ||
            Math.abs(x) > 5000 || Math.abs(y) > 5000 || z < -300 || z > 1500) {
            messageClient("Race save failed: invalid checkpoint " + (i + 1), client, COLOUR_RED);
            return;
        }

        // Keep the database small and readable.
        points.push([
            Math.round(x * 1000) / 1000,
            Math.round(y * 1000) / 1000,
            Math.round(z * 1000) / 1000
        ]);
    }

    let publicUsername = String(client.name || "player");
    let routeName = cleanRaceToken(requestedName || "", "");
    let command = allocateRouteCommand(publicUsername, routeName);

    if (!command) {
        messageClient("Race save failed: invalid launcher username.", client, COLOUR_RED);
        return;
    }

    savedRaceRoutes[command] = {
        command: command,
        owner: publicUsername,
        ownerKey: routeOwnerKey(client),
        gtacName: publicUsername,
        name: routeName,
        points: points
    };

    if (!persistRaceDatabase()) {
        messageClient("Race could not be written to the server database.", client, COLOUR_RED);
        return;
    }

    registerSavedRaceCommand(command);

    messageClient("Race saved permanently: /" + command, client, COLOUR_GREEN);
    messageClient(points.length + " checkpoints. Type /races to see all saved races.", client, COLOUR_YELLOW);
});

// F1 can request the help panel without chat command.
addNetworkHandler("freeroam:requestHelp", function(client) {
    showHelp(client);
});


// ============================================================
// F4 VEHICLE SPAWNER
// ============================================================

const vspAllowedModels = [92,101,105,119,90,91,94,95,96,99,100,102,109,111,112,114,129,93,98,103,104,108,130,132,133,144,145,146,149,97,106,107,116,117,118,122,123,110,113,121,127,128,148,134,135,136,137,138,139,120,142,143,126,115,150];
const vspLastSpawn = {};

addCommandHandler("vspawn", function(cmd, args, client) {
    triggerNetworkEvent("g3vsp:toggle", client);
});

addNetworkHandler("g3vsp:spawn", function(client, model) {
    if (!client || !client.player)
        return;

    model = Number(model);

    if (!isFinite(model) || vspAllowedModels.indexOf(model) === -1) {
        messageClient("Vehicle spawner rejected an invalid model.", client, COLOUR_RED);
        return;
    }

    let key = String(client.name || "player").toLowerCase();
    let now = sdl.ticks;
    let last = vspLastSpawn[key] || 0;

    if ((now - last) < 650)
        return;

    vspLastSpawn[key] = now;

    try {
        let p = client.player.position;

        let vehicle = gta.createVehicle(
            model,
            new Vec3(p.x + 4.0, p.y + 1.5, p.z + 0.35)
        );

        try {
            vehicle.heading = client.player.heading;
        } catch (e) {}

        try {
            vehicle.randomiseColours();
        } catch (e) {}

        messageClient(
            "Spawned vehicle model " + model + ".",
            client,
            COLOUR_GREEN
        );
    } catch (e) {
        messageClient("Vehicle spawn failed: " + e, client, COLOUR_RED);
    }
});

