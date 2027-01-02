"use strict";

// www.siljo-planet.net - GTA IV Complete Edition Free Roam v1

const BROKER_SPAWN = new Vec3(944.0, 89.0, 36.5);

const skins = [
    { name: "Niko Bellic", model: 1862763509 },
    { name: "Male Multiplayer", model: -2020305438 },
    { name: "Female Multiplayer", model: -641875910 },
    { name: "Roman", model: -1992728631 },
    { name: "Little Jacob", model: 1487004273 },
    { name: "Brucie", model: -1729980128 },
    { name: "Dwayne", model: -617264103 },
    { name: "Playboy X", model: 1794146792 },
    { name: "Packie", model: 1690783035 },
    { name: "Johnny Klebitz", model: -911507684 },
    { name: "Luis", model: -492470690 },
    { name: "Vlad", model: 896408642 },
    { name: "Dmitri", model: 237497537 },
    { name: "Faustin", model: 57218969 }
];

const skinState = {};
const ivEpisodeState = {};

// Safe skin indexes for each Complete Edition episode.
// GTA IV: Niko + base story characters
// TLAD: Johnny + multiplayer models
// TBoGT: Luis + multiplayer models
const episodeSkinIndexes = {
    0: [0,1,2,3,4,5,6,7,8,11,12,13],
    1: [9,1,2],
    2: [10,1,2]
};

function episodeName(episode) {
    episode = Number(episode);

    if (episode === 1)
        return "The Lost and Damned";

    if (episode === 2)
        return "The Ballad of Gay Tony";

    return "GTA IV";
}

function episodeDefaultSkinIndex(episode) {
    episode = Number(episode);

    if (episode === 1)
        return 9;   // Johnny

    if (episode === 2)
        return 10;  // Luis

    return 0;       // Niko
}

function allowedSkinIndexes(client) {
    let ep = ivEpisodeState[key(client)];

    if (ep === undefined)
        ep = 0;

    return episodeSkinIndexes[ep] || episodeSkinIndexes[0];
}


const vehicleNames = {
    admiral:1264341792,
    ambulance:1171614426,
    banshee:-1041692462,
    blista:-344943009,
    bobcat:1075851868,
    bus:-713569950,
    cavalcade:2006918058,
    comet:1063483177,
    coquette:108773431,
    dukes:723973206,
    fib:1127131465,
    feltzer:-1097828879,
    firetruck:1938952078,
    futo:2016857647,
    huntley:486987393,
    infernus:418536135,
    landstalker:1269098716,
    maverick:-1660661558,
    moonbeam:525509695,
    nrg900:1203311498,
    patriot:-808457413,
    pcj600:-909201658,
    police:2046537925,
    policemaverick:353883353,
    rancher:1390084576,
    ruiner:-227741703,
    sabregt:-1685021548,
    sanchez:788045382,
    sentinel:1349725314,
    sultan:970598228,
    sultanrs:-295689028,
    supergt:1821991593,
    taxi:-956048545,
    turismo:-1896659641,
    vigero:-825837129,
    voodoo:2006667053,
    annihilator:837858166,
    dinghy:1033245328,
    jetmax:861409633
};

const randomVehicles = [
    1264341792, -1041692462, -344943009, 1075851868, 1063483177,
    108773431, 723973206, -1097828879, 2016857647, 486987393,
    418536135, 1269098716, 1203311498, -808457413, -909201658,
    1390084576, -227741703, -1685021548, 788045382, 1349725314,
    970598228, -295689028, 1821991593, -956048545, -1896659641,
    -825837129, 2006667053
];

const weaponNames = {
    bat:1,
    baseballbat:1,
    poolcue:2,
    knife:3,
    grenade:4,
    molotov:5,
    pistol:7,
    deagle:9,
    shotgun:10,
    baretta:11,
    uzi:12,
    microuzi:12,
    mp5:13,
    ak47:14,
    m4:15,
    sniper:16,
    m40a1:17,
    rpg:18
};

function key(client) {
    return String(client && client.name ? client.name : "player").toLowerCase();
}

function cleanName(text) {
    return String(text || "").toLowerCase().replace(/[\s_\-.'#]/g, "");
}

function respawn(client, skinModel) {
    let k = key(client);
    let ep = ivEpisodeState[k];

    if (ep === undefined)
        ep = 0;

    let defaultIndex = episodeDefaultSkinIndex(ep);
    let model = skinModel || skins[defaultIndex].model;

    spawnPlayer(client, BROKER_SPAWN, 0.0, model);
    ivBorn(client);
    fadeCamera(client, true);
}

function changeSkin(client, index) {
    if (!client || !client.player)
        return;

    index = ((index % skins.length) + skins.length) % skins.length;
    skinState[key(client)] = index;

    let p = client.player.position;
    let heading = 0.0;

    try { heading = client.player.heading; } catch (e) {}

    spawnPlayer(
        client,
        new Vec3(p.x, p.y, p.z + 0.2),
        heading,
        skins[index].model
    );
    ivBorn(client);
    fadeCamera(client, true);

    messageClient(
        "Skin: " + skins[index].name,
        client,
        COLOUR_GREEN
    );
}

function cycleSkin(client) {
    let k = key(client);
    let allowed = allowedSkinIndexes(client);
    let current = skinState[k];

    if (current === undefined)
        current = episodeDefaultSkinIndex(ivEpisodeState[k] || 0);

    let pos = allowed.indexOf(current);

    if (pos < 0)
        pos = 0;
    else
        pos = (pos + 1) % allowed.length;

    changeSkin(client, allowed[pos]);
}

function resolveVehicle(text) {
    let raw = String(text || "").trim();

    if (/^-?\d+$/.test(raw))
        return parseInt(raw, 10);

    let name = cleanName(raw);
    return vehicleNames[name] !== undefined ? vehicleNames[name] : null;
}

function spawnCar(client, model) {
    if (!client || !client.player)
        return;

    let p = client.player.position;

    try {
        gta.createVehicle(
            model,
            new Vec3(p.x + 5.0, p.y + 2.0, p.z + 1.0)
        );

        messageClient(
            "Vehicle spawned: " + model,
            client,
            COLOUR_GREEN
        );
    } catch (e) {
        messageClient(
            "Vehicle spawn failed: " + e,
            client,
            COLOUR_RED
        );
    }
}

function teleport(client, pos, name) {
    if (!client || !client.player)
        return;

    try {
        let target = client.player;

        if (client.player.vehicle)
            target = client.player.vehicle;

        target.position = pos;

        messageClient(
            "Teleported to " + name + ".",
            client,
            COLOUR_GREEN
        );
    } catch (e) {
        messageClient("Teleport failed: " + e, client, COLOUR_RED);
    }
}

function showHelp(client) {
    triggerNetworkEvent("ivfree:showHelp", client);
}

addEventHandler("OnPlayerJoined", function(event, client) {
    let k = key(client);

    delete ivEpisodeState[k];
    delete skinState[k];

    messageClient(
        "Welcome to www.siljo-planet.net GTA IV Complete Edition!",
        client,
        COLOUR_GREEN
    );
    messageClient(
        "Detecting selected episode: GTA IV / TLAD / TBoGT ...",
        client,
        COLOUR_YELLOW
    );

    // Fallback only if the client never reports gta.ivEpisode.
    setTimeout(function() {
        try {
            if (ivEpisodeState[k] !== undefined)
                return;

            ivEpisodeState[k] = 0;
            skinState[k] = episodeDefaultSkinIndex(0);
            respawn(client, skins[skinState[k]].model);

            messageClient(
                "Episode fallback: GTA IV (Niko).",
                client,
                COLOUR_YELLOW
            );
        } catch (e) {}
    }, 2500);
});


addNetworkHandler("ivfree:episode", function(client, episode) {
    if (!client)
        return;

    episode = Number(episode);

    if (episode !== 0 && episode !== 1 && episode !== 2)
        episode = 0;

    let k = key(client);

    ivEpisodeState[k] = episode;

    let index = episodeDefaultSkinIndex(episode);
    skinState[k] = index;

    respawn(client, skins[index].model);

    messageClient(
        "Episode: " + episodeName(episode) +
        " | character: " + skins[index].name,
        client,
        COLOUR_GREEN
    );

    messageClient(
        "F1 help | F2 next skin | F3 score | F4 vehicles",
        client,
        COLOUR_YELLOW
    );
});

addCommandHandler("episode", function(cmd, args, client) {
    let ep = ivEpisodeState[key(client)];

    if (ep === undefined) {
        messageClient(
            "Episode has not been detected yet.",
            client,
            COLOUR_YELLOW
        );
        return;
    }

    messageClient(
        "Current episode: " + episodeName(ep) +
        " (" + ep + ")",
        client,
        COLOUR_GREEN
    );
});

addCommandHandler("help", function(cmd, args, client) {
    showHelp(client);
});

function spBrokerSpawn(client) {
    let k = key(client);
    let ep = ivEpisodeState[k];

    if (ep === undefined)
        ep = 0;

    let idx = skinState[k];

    if (idx === undefined)
        idx = episodeDefaultSkinIndex(ep);

    respawn(client, skins[idx].model);
}

addCommandHandler("respawn", function(cmd, args, client) {
    spBrokerSpawn(client);
});

addCommandHandler("skin", function(cmd, args, client) {
    let index = parseInt(String(args || "").trim(), 10);

    let allowed = allowedSkinIndexes(client);

    if (
        isNaN(index) ||
        index < 0 ||
        index >= skins.length ||
        allowed.indexOf(index) === -1
    ) {
        messageClient(
            "That skin is not available for the selected episode. Use /skins.",
            client,
            COLOUR_YELLOW
        );
        return;
    }

    changeSkin(client, index);
});

addCommandHandler("skins", function(cmd, args, client) {
    let ep = ivEpisodeState[key(client)];

    if (ep === undefined)
        ep = 0;

    messageClient(
        "=== " + episodeName(ep) + " SKINS ===",
        client,
        COLOUR_YELLOW
    );

    let allowed = allowedSkinIndexes(client);

    for (let i = 0; i < allowed.length; i++) {
        let idx = allowed[i];

        messageClient(
            idx + " - " + skins[idx].name,
            client,
            COLOUR_GREEN
        );
    }
});

addCommandHandler("randomskin", function(cmd, args, client) {
    let allowed = allowedSkinIndexes(client);
    changeSkin(
        client,
        allowed[Math.floor(Math.random() * allowed.length)]
    );
});

addCommandHandler("car", function(cmd, args, client) {
    let model = resolveVehicle(args);

    if (model === null) {
        messageClient(
            "Usage: /car <name|hash>. Type /garage.",
            client,
            COLOUR_YELLOW
        );
        return;
    }

    spawnCar(client, model);
});

addCommandHandler("randomcar", function(cmd, args, client) {
    spawnCar(
        client,
        randomVehicles[Math.floor(Math.random() * randomVehicles.length)]
    );
});

addCommandHandler("garage", function(cmd, args, client) {
    messageClient("=== GTA IV GARAGE ===", client, COLOUR_YELLOW);
    messageClient(
        "infernus turismo comet coquette banshee sultan sultanrs supergt",
        client,
        COLOUR_GREEN
    );
    messageClient(
        "nrg900 pcj600 sanchez patriot huntley police taxi",
        client,
        COLOUR_GREEN
    );
    messageClient(
        "maverick policemaverick annihilator dinghy jetmax",
        client,
        COLOUR_GREEN
    );
    messageClient(
        "Use /car <name|model hash> or /randomcar",
        client,
        COLOUR_YELLOW
    );
});

addCommandHandler("weapons", function(cmd, args, client) {
    triggerNetworkEvent("ivfree:weapons", client, false);
});

addCommandHandler("heavy", function(cmd, args, client) {
    triggerNetworkEvent("ivfree:weapons", client, true);
});

addCommandHandler("weapon", function(cmd, args, client) {
    let parts = String(args || "").trim().split(/\s+/);

    if (!parts[0]) {
        messageClient(
            "Usage: /weapon <name|id> [ammo]",
            client,
            COLOUR_YELLOW
        );
        return;
    }

    let id = null;

    if (/^\d+$/.test(parts[0]))
        id = parseInt(parts[0], 10);
    else
        id = weaponNames[cleanName(parts[0])];

    if (id === undefined || id === null) {
        messageClient("Unknown weapon. Type /weaponlist.", client, COLOUR_RED);
        return;
    }

    let ammo = parseInt(parts[1], 10);

    if (isNaN(ammo))
        ammo = 250;

    ammo = Math.max(1, Math.min(5000, ammo));

    triggerNetworkEvent("ivfree:giveWeapon", client, id, ammo);
});

addCommandHandler("weaponlist", function(cmd, args, client) {
    messageClient("=== GTA IV WEAPONS ===", client, COLOUR_YELLOW);
    messageClient(
        "7 pistol | 9 deagle | 10 shotgun | 11 baretta",
        client,
        COLOUR_GREEN
    );
    messageClient(
        "12 uzi | 13 mp5 | 14 ak47 | 15 m4",
        client,
        COLOUR_GREEN
    );
    messageClient(
        "16 sniper | 17 m40a1 | 18 rpg | 4 grenade | 5 molotov",
        client,
        COLOUR_GREEN
    );
});

addCommandHandler("broker", function(cmd, args, client) {
    teleport(client, BROKER_SPAWN, "Broker");
});

addCommandHandler("goto", function(cmd, args, client) {
    let parts = String(args || "").trim().split(/\s+/);

    if (parts.length < 3) {
        messageClient(
            "Usage: /goto <x> <y> <z>",
            client,
            COLOUR_YELLOW
        );
        return;
    }

    let x = parseFloat(parts[0]);
    let y = parseFloat(parts[1]);
    let z = parseFloat(parts[2]);

    if (isNaN(x) || isNaN(y) || isNaN(z)) {
        messageClient("Invalid coordinates.", client, COLOUR_RED);
        return;
    }

    teleport(client, new Vec3(x, y, z), "custom coordinates");
});

addCommandHandler("coords", function(cmd, args, client) {
    if (!client.player)
        return;

    let p = client.player.position;

    messageClient(
        "Coords: " +
        p.x.toFixed(2) + " " +
        p.y.toFixed(2) + " " +
        p.z.toFixed(2),
        client,
        COLOUR_GREEN
    );
});



bindKey(SDLK_F2, KEYSTATE_DOWN, function(event, client) {
    cycleSkin(client);
});


// ============================================================
// Persistent Race / GTA Race
// ============================================================
const RACE_DB_FILE = "race_routes.json";
let savedRaceRoutes = {};

const RESERVED_RACE_COMMANDS = {
    races:true, myraces:true, racesave:true, racedelete:true,
    racerecord:true, racestop:true, raceclear:true,
    raceplay:true, gtarace:true, racecancel:true,
    forklift:true, forkliftcancel:true
};

function raceCleanToken(value, fallback) {
    let s = String(value || "").toLowerCase();
    s = s.replace(/[^a-z0-9]+/g, "_");
    s = s.replace(/^_+|_+$/g, "");
    if (!s) s = fallback || "";
    if (s.length > 24) s = s.substring(0, 24);
    return s;
}

function raceOwnerKey(client) {
    return raceCleanToken(client ? client.name : "", "player");
}

function raceBaseCommand(client, routeName) {
    let owner = raceCleanToken(client ? client.name : "", "player");
    let name = raceCleanToken(routeName, "");
    let cmd = "race" + owner + (name ? "_" + name : "");
    if (RESERVED_RACE_COMMANDS[cmd]) cmd += "_track";
    return cmd;
}

function raceDisplayName(route) {
    if (!route) return "Race";
    return route.name ? route.owner + " / " + route.name : route.owner;
}

function racePersist() {
    try {
        saveTextFile(RACE_DB_FILE, JSON.stringify({version:2, routes:savedRaceRoutes}));
        return true;
    } catch (e) {
        console.log("[race] save failed: " + e);
        return false;
    }
}

function raceValidateStored(route) {
    if (!route || typeof route !== "object") return false;
    if (typeof route.command !== "string" || !route.command) return false;
    if (typeof route.owner !== "string" || !route.owner) return false;
    if (!Array.isArray(route.points) || route.points.length < 2 || route.points.length > 1000) return false;

    for (let i = 0; i < route.points.length; i++) {
        let p = route.points[i];
        if (!Array.isArray(p) || p.length < 3) return false;
        let x = Number(p[0]), y = Number(p[1]), z = Number(p[2]);
        if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return false;
        if (Math.abs(x) > 15000 || Math.abs(y) > 15000 || z < -1000 || z > 3000) return false;
    }
    return true;
}

function raceAllocateCommand(client, routeName) {
    let base = raceBaseCommand(client, routeName);
    let cmd = base;
    let n = 2;
    while (savedRaceRoutes[cmd]) {
        cmd = base + "_" + n;
        n++;
    }
    return cmd;
}

function racePlacePlayer(client, startPoint, gridIndex) {
    if (!client || !client.player || !startPoint) return;

    let lane = Number(gridIndex || 0);
    let ox = (lane % 4) * 3.0;
    let oy = Math.floor(lane / 4) * 4.0;
    let pos = new Vec3(
        Number(startPoint[0]) + ox,
        Number(startPoint[1]) + oy,
        Number(startPoint[2]) + 1.0
    );

    try {
        let target = client.player.vehicle ? client.player.vehicle : client.player;
        target.position = pos;
        try { target.velocity = new Vec3(0.0, 0.0, 0.0); } catch (e) {}
    } catch (e) {
        messageClient("Race start teleport failed: " + e, client, COLOUR_RED);
    }
}

function raceBroadcast(route, gtaRace, starter) {
    if (!route || !route.points || route.points.length < 2) return;

    let payload = JSON.stringify(route.points);
    let clients = getClients();

    for (let i = 0; i < clients.length; i++) {
        let c = clients[i];
        if (!c || !c.player) continue;

        racePlacePlayer(c, route.points[0], i);

        triggerNetworkEvent(
            "ivrace:startRace",
            c,
            route.command,
            raceDisplayName(route),
            payload,
            gtaRace === true
        );

        if (gtaRace === true) {
            try { triggerNetworkEvent("ivfree:weapons", c, true); } catch (e) {}
        }
    }

    message(
        String(starter ? starter.name : "Server") +
        " started " + (gtaRace ? "GTA Race" : "Race") +
        ": /" + route.command +
        " [" + (route.points.length - 1) + " checkpoints]",
        COLOUR_YELLOW
    );
}

function raceRegisterCommand(command) {
    if (!savedRaceRoutes[command]) return;

    addCommandHandler(command, function(cmd, args, client) {
        raceBroadcast(savedRaceRoutes[command], false, client);
    }, true);
}

function raceLoadDatabase() {
    savedRaceRoutes = {};

    try {
        let raw = loadTextFile(RACE_DB_FILE);
        if (raw !== null && String(raw).trim().length > 0) {
            let parsed = JSON.parse(raw);
            let routes = parsed && parsed.routes ? parsed.routes : {};

            for (let key in routes) {
                let route = routes[key];
                if (!raceValidateStored(route)) continue;

                route.command = raceCleanToken(route.command, "");
                if (!route.command || RESERVED_RACE_COMMANDS[route.command]) continue;

                route.owner = String(route.owner || "player");
                route.ownerKey = raceCleanToken(route.ownerKey || route.owner, "player");
                route.name = raceCleanToken(route.name || "", "");
                savedRaceRoutes[route.command] = route;
            }
        }
    } catch (e) {
        console.log("[race] load failed, starting empty: " + e);
        savedRaceRoutes = {};
    }

    for (let command in savedRaceRoutes)
        raceRegisterCommand(command);

    racePersist();
    console.log("[race] loaded " + Object.keys(savedRaceRoutes).length + " saved route(s)");
}

function raceList(client, page, mineOnly) {
    let keys = [];
    let mine = raceOwnerKey(client);

    for (let key in savedRaceRoutes) {
        let route = savedRaceRoutes[key];
        let ownerKey = raceCleanToken(route.ownerKey || route.owner || "", "player");
        if (mineOnly && ownerKey !== mine) continue;
        keys.push(key);
    }

    keys.sort();
    let perPage = 8;
    let pages = Math.max(1, Math.ceil(keys.length / perPage));
    page = parseInt(page, 10);
    if (isNaN(page) || page < 1) page = 1;
    if (page > pages) page = pages;

    messageClient(mineOnly ? "=== MY RACES ===" : "=== SAVED RACES ===", client, COLOUR_YELLOW);

    if (keys.length === 0) {
        messageClient(
            "No saved races. /racerecord -> drive -> /racestop -> /racesave [name]",
            client,
            COLOUR_YELLOW
        );
        return;
    }

    let start = (page - 1) * perPage;
    let end = Math.min(keys.length, start + perPage);

    for (let i = start; i < end; i++) {
        let route = savedRaceRoutes[keys[i]];
        messageClient(
            "/" + route.command + " [" + (route.points.length - 1) + " CP] by " +
            route.owner + (route.name ? " / " + route.name : ""),
            client,
            COLOUR_GREEN
        );
    }

    messageClient(
        "Page " + page + "/" + pages + " | /raceplay <race> | /gtarace <race>",
        client,
        COLOUR_YELLOW
    );
}

function raceFindCommand(raw) {
    let token = String(raw || "").trim();
    if (token.charAt(0) === "/") token = token.substring(1);
    token = raceCleanToken(token, "");
    if (token && token.indexOf("race") !== 0) token = "race" + token;
    return savedRaceRoutes[token] ? token : "";
}

addCommandHandler("racerecord", function(cmd, args, client) {
    triggerNetworkEvent("ivrace:recordStart", client);
});

addCommandHandler("racestop", function(cmd, args, client) {
    triggerNetworkEvent("ivrace:recordStop", client);
});

addCommandHandler("raceclear", function(cmd, args, client) {
    triggerNetworkEvent("ivrace:recordClear", client);
});

addCommandHandler("racesave", function(cmd, args, client) {
    triggerNetworkEvent("ivrace:requestRouteUpload", client, String(args || "").trim());
});

addCommandHandler("races", function(cmd, args, client) {
    raceList(client, String(args || "").trim(), false);
});

addCommandHandler("myraces", function(cmd, args, client) {
    raceList(client, String(args || "").trim(), true);
});

addCommandHandler("raceplay", function(cmd, args, client) {
    let command = raceFindCommand(args);
    if (!command) {
        messageClient("Race not found. Type /races", client, COLOUR_RED);
        return;
    }
    raceBroadcast(savedRaceRoutes[command], false, client);
});

addCommandHandler("gtarace", function(cmd, args, client) {
    let raw = String(args || "").trim();

    if (!raw) {
        messageClient(
            "GTA Race uses the SAME saved routes as normal Race.",
            client,
            COLOUR_YELLOW
        );
        raceList(client, 1, false);
        return;
    }

    let command = raceFindCommand(raw);

    if (!command) {
        messageClient("GTA Race not found. Type /gtaraces", client, COLOUR_RED);
        return;
    }

    raceBroadcast(savedRaceRoutes[command], true, client);
});

addCommandHandler("gtaraces", function(cmd, args, client) {
    messageClient(
        "Every saved route can be played as Race or GTA Race.",
        client,
        COLOUR_YELLOW
    );
    raceList(client, String(args || "").trim(), false);
});

addCommandHandler("racecancel", function(cmd, args, client) {
    let clients = getClients();

    for (let i = 0; i < clients.length; i++)
        triggerNetworkEvent("ivrace:cancelRace", clients[i]);

    if (typeof ivForkliftRaceCancelAll === "function")
        ivForkliftRaceCancelAll(false);

    message(client.name + " cancelled the current race.", COLOUR_YELLOW);
});

addCommandHandler("racedelete", function(cmd, args, client) {
    let wanted = String(args || "").trim();
    let command = raceFindCommand(wanted);
    let mine = raceOwnerKey(client);

    if (!command) {
        let shortName = raceCleanToken(wanted, "");
        for (let key in savedRaceRoutes) {
            let route = savedRaceRoutes[key];
            let ownerKey = raceCleanToken(route.ownerKey || route.owner || "", "player");
            if (ownerKey !== mine) continue;
            if (raceCleanToken(route.name || "", "") === shortName) {
                command = key;
                break;
            }
        }
    }

    if (!command || !savedRaceRoutes[command]) {
        messageClient("Your race was not found. Type /myraces", client, COLOUR_RED);
        return;
    }

    let route = savedRaceRoutes[command];
    let ownerKey = raceCleanToken(route.ownerKey || route.owner || "", "player");

    if (ownerKey !== mine) {
        messageClient("You can only delete your own races.", client, COLOUR_RED);
        return;
    }

    try { removeCommandHandler(command); } catch (e) {}
    delete savedRaceRoutes[command];
    racePersist();
    messageClient("Deleted race /" + command, client, COLOUR_GREEN);
});

addNetworkHandler("ivrace:saveRouteUpload", function(client, requestedName, jsonPayload) {
    if (!client || !client.player) return;

    let payload = String(jsonPayload || "");
    if (!payload || payload.length > 300000) {
        messageClient("Race save failed: invalid/oversized route.", client, COLOUR_RED);
        return;
    }

    let raw = null;
    try { raw = JSON.parse(payload); }
    catch (e) {
        messageClient("Race save failed: invalid route data.", client, COLOUR_RED);
        return;
    }

    if (!Array.isArray(raw) || raw.length < 2 || raw.length > 1000) {
        messageClient("Race save failed: route must contain 2-1000 points.", client, COLOUR_RED);
        return;
    }

    let points = [];

    for (let i = 0; i < raw.length; i++) {
        let p = raw[i];
        if (!Array.isArray(p) || p.length < 3) {
            messageClient("Race save failed at point " + (i + 1) + ".", client, COLOUR_RED);
            return;
        }

        let x = Number(p[0]), y = Number(p[1]), z = Number(p[2]);
        if (!isFinite(x) || !isFinite(y) || !isFinite(z) ||
            Math.abs(x) > 15000 || Math.abs(y) > 15000 ||
            z < -1000 || z > 3000) {
            messageClient("Race save failed: invalid point " + (i + 1) + ".", client, COLOUR_RED);
            return;
        }

        points.push([
            Math.round(x * 1000) / 1000,
            Math.round(y * 1000) / 1000,
            Math.round(z * 1000) / 1000
        ]);
    }

    let command = raceAllocateCommand(client, String(requestedName || "").trim());

    savedRaceRoutes[command] = {
        command: command,
        owner: String(client.name || "player"),
        ownerKey: raceOwnerKey(client),
        name: raceCleanToken(requestedName || "", ""),
        points: points
    };

    if (!racePersist()) {
        delete savedRaceRoutes[command];
        messageClient("Race could not be written to race_routes.json.", client, COLOUR_RED);
        return;
    }

    raceRegisterCommand(command);
    messageClient("Race saved permanently: /" + command, client, COLOUR_GREEN);
    messageClient(
        "Normal: /" + command + " | GTA Race: /gtarace " + command,
        client,
        COLOUR_YELLOW
    );
});

addNetworkHandler("ivrace:finishRace", function(client, command, gtaRace, elapsed) {
    elapsed = Number(elapsed);

    if (!isFinite(elapsed) || elapsed < 0 || elapsed > 86400)
        return;

    let cleanCommand = raceCleanToken(command, "race");

    if (
        cleanCommand === "forklift" &&
        typeof ivForkliftRaceHandleFinish === "function" &&
        ivForkliftRaceHandleFinish(client, elapsed)
    ) {
        return;
    }

    message(
        client.name + " finished " +
        (gtaRace ? "GTA Race" : "Race") +
        " /" + cleanCommand +
        " in " + elapsed.toFixed(2) + "s",
        COLOUR_GREEN
    );
});

raceLoadDatabase();


// ============================================================
// SAME-WORLD MODES: Deathmatch / Team Deathmatch / Gun Game
// No dimensions are used: all players remain in the same world.
// ============================================================

const MODE_FREE = "free";
const MODE_DM = "dm";
const MODE_TDM = "tdm";
const MODE_GUNGAME = "gungame";

const modeArenas = {
    1: {
        name: "Broker",
        spawns: [
            [944.0,89.0,36.5],[928.0,103.0,36.5],
            [960.0,75.0,36.5],[975.0,105.0,36.5]
        ],
        red: [
            [928.0,103.0,36.5],[936.0,98.0,36.5]
        ],
        blue: [
            [975.0,105.0,36.5],[967.0,99.0,36.5]
        ]
    },
    2: {
        name: "Algonquin",
        spawns: [
            [84.0,1127.0,14.8],[62.0,1110.0,14.8],
            [108.0,1144.0,14.8],[120.0,1095.0,14.8]
        ],
        red: [
            [62.0,1110.0,14.8],[72.0,1118.0,14.8]
        ],
        blue: [
            [120.0,1095.0,14.8],[111.0,1104.0,14.8]
        ]
    },
    3: {
        name: "Alderney",
        spawns: [
            [-1010.0,1280.0,24.0],[-1030.0,1265.0,24.0],
            [-985.0,1295.0,24.0],[-970.0,1250.0,24.0]
        ],
        red: [
            [-1030.0,1265.0,24.0],[-1020.0,1272.0,24.0]
        ],
        blue: [
            [-970.0,1250.0,24.0],[-980.0,1258.0,24.0]
        ]
    }
};

const modePlayers = {};
const modeTeams = {};
const modeArena = {};
const modeReturnPos = {};
const modeStats = {};
const modeGunLevel = {};

let modeTdmRedScore = 0;
let modeTdmBlueScore = 0;

function modeKey(client) {
    return String(client && client.name ? client.name : "player").toLowerCase();
}

function modeEnsureStats(client) {
    let k = modeKey(client);

    if (!modeStats[k]) {
        modeStats[k] = {
            name: String(client.name || "player"),
            kills: 0,
            deaths: 0
        };
    }

    return modeStats[k];
}

function modeName(mode) {
    if (mode === MODE_DM) return "Deathmatch";
    if (mode === MODE_TDM) return "Team Deathmatch";
    if (mode === MODE_GUNGAME) return "Gun Game";
    return "Free Roam";
}

function modeArenaId(value) {
    let id = parseInt(value, 10);

    if (isNaN(id) || !modeArenas[id])
        return 1;

    return id;
}

function modeRememberReturn(client) {
    let k = modeKey(client);

    if (modePlayers[k] && modePlayers[k] !== MODE_FREE)
        return;

    if (!client || !client.player)
        return;

    try {
        let p = client.player.position;
        modeReturnPos[k] = [p.x, p.y, p.z];
    } catch (e) {}
}

function modePick(list) {
    return list[Math.floor(Math.random() * list.length)];
}

function modeTeamCount(team) {
    let count = 0;
    let clients = getClients();

    for (let i = 0; i < clients.length; i++) {
        let c = clients[i];
        let k = modeKey(c);

        if (modePlayers[k] === MODE_TDM && modeTeams[k] === team)
            count++;
    }

    return count;
}

function modeAutoTeam() {
    return modeTeamCount("red") <= modeTeamCount("blue") ? "red" : "blue";
}

function modeCurrentSkin(client) {
    try {
        let k = modeKey(client);
        let ep = ivEpisodeState[k];

        if (ep === undefined)
            ep = 0;

        let i = skinState[k];

        if (i === undefined)
            i = episodeDefaultSkinIndex(ep);

        return skins[i] ? skins[i].model : skins[episodeDefaultSkinIndex(ep)].model;
    } catch (e) {}

    return 0;
}

function modeSendLoadout(client) {
    let k = modeKey(client);
    let mode = modePlayers[k] || MODE_FREE;
    let level = modeGunLevel[k] || 0;

    setTimeout(function() {
        try {
            triggerNetworkEvent("ivmode:setLoadout", client, mode, level);
        } catch (e) {}
    }, 300);
}

function modeSpawn(client) {
    if (!client)
        return;

    let k = modeKey(client);
    let mode = modePlayers[k] || MODE_FREE;

    if (mode === MODE_FREE)
        return;

    let arenaId = modeArenaId(modeArena[k]);
    let arena = modeArenas[arenaId];
    let spawn = null;

    if (mode === MODE_TDM) {
        let team = modeTeams[k] || modeAutoTeam();
        modeTeams[k] = team;
        spawn = modePick(team === "red" ? arena.red : arena.blue);
    } else {
        spawn = modePick(arena.spawns);
    }

    let skin = modeCurrentSkin(client);

    spawnPlayer(
        client,
        new Vec3(spawn[0], spawn[1], spawn[2]),
        0.0,
        skin
    );
    ivBorn(client);

    fadeCamera(client, true);

    try {
        // health is getter-only in this GTA IV client build.
        client.player.armour =
            mode === MODE_GUNGAME ? 0.0 :
            (mode === MODE_TDM ? 50.0 : 35.0);
    } catch (e) {}

    modeSendLoadout(client);

    triggerNetworkEvent(
        "ivmode:modeChanged",
        client,
        mode,
        arena.name,
        modeTeams[k] || ""
    );
}

function modeJoin(client, mode, arenaId, team) {
    if (!client || !client.player)
        return;

    let k = modeKey(client);

    modeRememberReturn(client);

    modePlayers[k] = mode;
    modeArena[k] = modeArenaId(arenaId);

    if (mode === MODE_TDM) {
        modeTeams[k] =
            team === "red" || team === "blue"
                ? team
                : modeAutoTeam();
    } else {
        delete modeTeams[k];
    }

    if (mode === MODE_GUNGAME)
        modeGunLevel[k] = 0;
    else
        delete modeGunLevel[k];

    modeSpawn(client);

    let teamText =
        mode === MODE_TDM
            ? " | team: " + modeTeams[k].toUpperCase()
            : "";

    messageClient(
        "Joined " + modeName(mode) +
        " | arena " + modeArena[k] +
        ": " + modeArenas[modeArena[k]].name +
        teamText,
        client,
        COLOUR_GREEN
    );
}

function modeLeave(client) {
    let k = modeKey(client);

    if (!modePlayers[k] || modePlayers[k] === MODE_FREE) {
        messageClient("You are not in a PvP mode.", client, COLOUR_YELLOW);
        return;
    }

    let oldMode = modePlayers[k];
    let oldModeName = modeName(oldMode);

    modePlayers[k] = MODE_FREE;
    delete modeTeams[k];
    delete modeArena[k];
    delete modeGunLevel[k];

    triggerNetworkEvent("ivmode:modeChanged", client, MODE_FREE, "", "");
    triggerNetworkEvent("ivmode:setLoadout", client, MODE_FREE, 0);

    let p = modeReturnPos[k];

    if (p && client.player) {
        try {
            client.player.position = new Vec3(p[0], p[1], p[2] + 0.5);
        } catch (e) {}
    }

    delete modeReturnPos[k];

    messageClient(
        "Left " + oldModeName + ". Returned to Free Roam.",
        client,
        COLOUR_GREEN
    );
}

function modeBuildScoreboard() {
    let text = "PVP MODES\n";
    text +=
        "TDM RED " + modeTdmRedScore +
        "  -  " + modeTdmBlueScore + " BLUE\n\n";

    let clients = getClients();
    let any = false;

    for (let i = 0; i < clients.length; i++) {
        let c = clients[i];
        let k = modeKey(c);
        let mode = modePlayers[k] || MODE_FREE;
        let st = modeEnsureStats(c);

        if (mode === MODE_FREE)
            continue;

        any = true;

        let suffix = "";

        if (mode === MODE_TDM)
            suffix = " " + String(modeTeams[k] || "?").toUpperCase();

        if (mode === MODE_GUNGAME)
            suffix = " LVL " + ((modeGunLevel[k] || 0) + 1);

        text +=
            c.name + " [" + modeName(mode) + suffix + "]" +
            "  K:" + st.kills + " D:" + st.deaths + "\n";
    }

    if (!any)
        text += "No players are currently in a PvP mode.\n";

    return text;
}

function modeShowScore(client) {
    triggerNetworkEvent(
        "ivmode:showScore",
        client,
        modeBuildScoreboard()
    );
}

function modeResetGunGameRound(winner) {
    message(
        winner.name + " WON GUN GAME! New round starts...",
        COLOUR_GREEN
    );

    let clients = getClients();

    for (let i = 0; i < clients.length; i++) {
        let c = clients[i];
        let k = modeKey(c);

        if (modePlayers[k] !== MODE_GUNGAME)
            continue;

        modeGunLevel[k] = 0;

        setTimeout(function() {
            try {
                if (modePlayers[modeKey(c)] === MODE_GUNGAME)
                    modeSpawn(c);
            } catch (e) {}
        }, 2000);
    }
}

addEventHandler("OnPlayerJoined", function(event, client) {
    let k = modeKey(client);

    modePlayers[k] = MODE_FREE;
    modeEnsureStats(client);
});

// GTA IV custom sync. Keep the existing arena handlers separate.
const ivLives = {};
let ivNextLife = 0;
function ivState(c) {
    const k = c.index;
    if (!ivLives[k] || ivLives[k].owner !== c)
        ivLives[k] = {owner:c, life:0, pending:false, duel:true, taken:0};
    return ivLives[k];
}
function ivFree(c) { return (modePlayers[modeKey(c)] || MODE_FREE) === MODE_FREE; }
function ivBorn(c) {
    const st = ivState(c);
    st.life = ++ivNextLife;
    st.pending = false;
    st.born = sdl.ticks;
    try {triggerNetworkEvent("spiv:life",c,st.life,st.duel);} catch(e){console.log("[SP-IV] life error "+e);}
}
function ivOnline(c) {
    const list = getClients();
    for(let i=0;i<list.length;i++) if(list[i] === c) return true;
    return false;
}
function ivQueue(c, reason) {
    const st = ivState(c);
    if (!st.life || st.pending || !ivFree(c)) return;
    const generation = st.life;
    st.pending = true;
    console.log("[SP-IV] down " + c.name + " via " + reason);
    setTimeout(function() {
        try {
            if (!ivOnline(c) || ivState(c)!==st || st.life!==generation || !st.pending) return;
            st.pending = false;
            if (!ivFree(c)) return;
            spBrokerSpawn(c);
            console.log("[SP-IV] respawn " + c.name + " Broker");
        } catch(e) {console.log("[SP-IV] respawn error " + e);}
    },2000);
}
addNetworkHandler("spiv:dead",function(c,life){
    if(c && ivState(c).life===life) ivQueue(c,"local");
});
addCommandHandler("ivpvp",function(cmd,args,c){
    const st=ivState(c);
    st.duel=!st.duel;
    triggerNetworkEvent("spiv:duel",c,st.duel);
    messageClient("IV Free Roam PvP " + (st.duel?"ON":"OFF"),c,COLOUR_YELLOW);
});
// Free Roam only. Both players must have PvP enabled.
addNetworkHandler("spiv:hit",function(c,life,targetIndex){
    if(!c) return;
    const a=ivState(c), now=sdl.ticks;
    if(!c.player || !ivFree(c) || !a.duel || a.pending || !a.life || a.life!==life) {
        return;
    }
    if(a.last!==undefined && ((now-a.last)>>>0)<150) {return;}
    const list=getClients();
    for(let i=0;i<list.length;i++){
        const v=list[i];
        if(!v || v===c || v.index!==targetIndex) continue;
        const b=ivState(v);
        if(!b.duel){return;}
        if(!v.player || !ivFree(v) || !b.life || b.pending){return;}
        if(((now-b.born)>>>0)<3000){return;}
        const p=c.player.position,q=v.player.position;
        if(!p || !q){return;}
        const x=p.x-q.x,y=p.y-q.y,z=p.z-q.z;
        if(!(x*x+y*y+z*z<=150*150)){return;}
        a.last=now; b.taken++;
        triggerNetworkEvent("spiv:impact",v,b.life,b.taken);
        return;
    }
});
function spVictim(ped) {
    if (!ped) return null;
    try {
        const owner = getClientFromPlayerElement(ped);
        if (owner) return owner;
    } catch (e) {}
    const clients = getClients();
    for (let i = 0; i < clients.length; ++i) {
        if (clients[i] && clients[i].player === ped) return clients[i];
    }
    return null;
}
addEventHandler("OnPedWasted", function(event, wastedPed, attackerEntity, weapon, pedPiece) {
    let victim = spVictim(wastedPed);
    if (!victim) return;

    let vk = modeKey(victim);
    let victimMode = modePlayers[vk] || MODE_FREE;

    if (victimMode === MODE_FREE) {
        if (!victim.player || victim.player === wastedPed) ivQueue(victim, "server");
        return;
    }

    modeEnsureStats(victim).deaths++;

    let killer = null;

    try {
        if (attackerEntity && attackerEntity.isType(ELEMENT_PLAYER))
            killer = getClientFromPlayerElement(attackerEntity);
    } catch (e) {}

    let gunGameWon = false;

    if (killer && killer !== victim) {
        let kk = modeKey(killer);
        let killerMode = modePlayers[kk] || MODE_FREE;

        if (killerMode === victimMode) {
            if (victimMode === MODE_TDM) {
                let killerTeam = modeTeams[kk] || "";
                let victimTeam = modeTeams[vk] || "";

                if (killerTeam && killerTeam === victimTeam) {
                    if (killerTeam === "red" && modeTdmRedScore > 0)
                        modeTdmRedScore--;

                    if (killerTeam === "blue" && modeTdmBlueScore > 0)
                        modeTdmBlueScore--;

                    message(
                        "TEAMKILL: " + killer.name +
                        " killed teammate " + victim.name,
                        COLOUR_RED
                    );
                } else {
                    modeEnsureStats(killer).kills++;

                    if (killerTeam === "red")
                        modeTdmRedScore++;
                    else if (killerTeam === "blue")
                        modeTdmBlueScore++;

                    message(
                        killer.name + " [" + killerTeam.toUpperCase() +
                        "] killed " + victim.name,
                        COLOUR_YELLOW
                    );
                }
            }
            else if (victimMode === MODE_GUNGAME) {
                modeEnsureStats(killer).kills++;

                let level = (modeGunLevel[kk] || 0) + 1;
                modeGunLevel[kk] = level;

                // Client has 8 Gun Game weapons: levels 0..7.
                if (level >= 8) {
                    gunGameWon = true;
                    modeResetGunGameRound(killer);
                } else {
                    modeSendLoadout(killer);

                    messageClient(
                        "Gun Game level " + (level + 1) + "/8",
                        killer,
                        COLOUR_GREEN
                    );
                }
            }
            else if (victimMode === MODE_DM) {
                modeEnsureStats(killer).kills++;

                message(
                    killer.name + " killed " + victim.name +
                    " in Deathmatch.",
                    COLOUR_YELLOW
                );
            }
        }
    }

    if (!gunGameWon) {
        setTimeout(function() {
            try {
                if ((modePlayers[modeKey(victim)] || MODE_FREE) !== MODE_FREE)
                    modeSpawn(victim);
            } catch (e) {}
        }, 1500);
    }
});

addCommandHandler("modes", function(cmd, args, client) {
    messageClient("=== SAME-WORLD PVP MODES ===", client, COLOUR_YELLOW);
    messageClient("/dm [1-3] - Free For All Deathmatch", client, COLOUR_GREEN);
    messageClient("/tdm [red|blue] [1-3] - Team Deathmatch", client, COLOUR_GREEN);
    messageClient("/gungame [1-3] - weapon progression mode", client, COLOUR_GREEN);
    messageClient("/arenas - list arena locations", client, COLOUR_GREEN);
    messageClient("/leavemode - return to Free Roam", client, COLOUR_GREEN);
    messageClient("/score or F3 - PvP scoreboard", client, COLOUR_GREEN);
});

addCommandHandler("arenas", function(cmd, args, client) {
    messageClient("=== PVP ARENAS ===", client, COLOUR_YELLOW);

    for (let id = 1; modeArenas[id]; id++) {
        messageClient(
            id + " - " + modeArenas[id].name,
            client,
            COLOUR_GREEN
        );
    }
});

addCommandHandler("dm", function(cmd, args, client) {
    modeJoin(
        client,
        MODE_DM,
        modeArenaId(String(args || "").trim()),
        ""
    );
});

addCommandHandler("tdm", function(cmd, args, client) {
    let parts = String(args || "").trim().split(/\s+/);
    let team = "";
    let arena = 1;

    if (parts[0] === "red" || parts[0] === "blue") {
        team = parts[0];
        arena = modeArenaId(parts[1]);
    } else {
        arena = modeArenaId(parts[0]);
        team = modeAutoTeam();
    }

    modeJoin(client, MODE_TDM, arena, team);
});

addCommandHandler("gungame", function(cmd, args, client) {
    modeJoin(
        client,
        MODE_GUNGAME,
        modeArenaId(String(args || "").trim()),
        ""
    );
});

addCommandHandler("leavemode", function(cmd, args, client) {
    modeLeave(client);
});

addCommandHandler("leavedm", function(cmd, args, client) {
    modeLeave(client);
});

addCommandHandler("leavetdm", function(cmd, args, client) {
    modeLeave(client);
});

addCommandHandler("leavegungame", function(cmd, args, client) {
    modeLeave(client);
});

addCommandHandler("score", function(cmd, args, client) {
    modeShowScore(client);
});

addCommandHandler("stats", function(cmd, args, client) {
    let k = modeKey(client);
    let st = modeEnsureStats(client);
    let mode = modePlayers[k] || MODE_FREE;
    let extra = "";

    if (mode === MODE_TDM)
        extra = " | " + String(modeTeams[k] || "").toUpperCase();

    if (mode === MODE_GUNGAME)
        extra = " | level " + ((modeGunLevel[k] || 0) + 1) + "/8";

    messageClient(
        client.name + " | " + modeName(mode) + extra +
        " | K:" + st.kills + " D:" + st.deaths,
        client,
        COLOUR_GREEN
    );
});

addNetworkHandler("ivmode:requestScore", function(client) {
    modeShowScore(client);
});



// ============================================================
// GTA IV FORKLIFT RACE
// Yes. Liberty City forklift racing. xD
// Same physical world, no dimensions.
// ============================================================

const IV_FORKLIFT_MODEL = 1491375716;

// Default Forklift Race is on the open apron/runway area at
// Francis International Airport instead of the Broker rooftop area.
// The first point is near the north/east runway end; the rest makes
// a wide airport loop that is much better suited to slow utility cars.
const ivForkliftDefaultRoute = [[2419.087,486.738,5.548],[2451.254,391.868,5.56],[2429.355,294.125,5.446],[2333.772,264.676,5.46],[2257.616,199.734,5.605],[2188.227,271.986,5.403],[2180.904,371.742,5.4],[2179.778,471.875,5.456],[2210.961,567.012,5.419],[2307.412,540.584,5.45],[2407.418,542.985,5.276],[2499.881,581.209,5.301],[2570.968,510.673,5.277],[2603.339,415.812,5.279],[2573.842,320.189,5.278],[2509.063,243.749,5.276],[2445.101,166.573,5.276],[2378.01,92.146,5.276],[2282.068,63.948,5.276],[2182.9,78.651,5.279],[2222.143,170.714,5.28],[2183.413,263.033,5.549],[2180.553,363.148,5.401],[2202.1,460.955,5.399],[2212.582,560.568,5.54],[2310.861,541.433,5.554],[2344.146,447.007,5.564],[2344.491,346.881,5.481],[2413.43,274.256,5.527],[2448.631,367.969,5.54],[2437.972,467.44,5.531],[2417.057,486.354,5.55]];

// The uploaded /racesiljo route is also stored in race_routes.json.
// Keep this hardcoded copy as a fallback so /forklift still has the
// exact airport route even if the route database cannot be read.
let ivForkliftRaceBusy = false;
let ivForkliftRaceVehicles = [];
let ivForkliftRaceParticipants = {};
let ivForkliftRaceFinishOrder = 0;
let ivForkliftRaceGeneration = 0;

function ivForkliftRaceKey(client) {
    return modeKey(client);
}

function ivForkliftRaceEligibleClients() {
    let result = [];
    let clients = getClients();

    for (let i = 0; i < clients.length; i++) {
        let c = clients[i];

        if (!c || !c.player)
            continue;

        let mode = modePlayers[modeKey(c)] || MODE_FREE;

        if (mode !== MODE_FREE)
            continue;

        result.push(c);
    }

    return result;
}

function ivForkliftRaceFindSavedRoute(starter, rawName) {
    let raw = String(rawName || "").trim();

    if (!raw)
        return null;

    let command = raceFindCommand(raw);

    if (!command && starter) {
        let wantedName = raceCleanToken(raw, "");
        let mine = raceOwnerKey(starter);

        for (let routeCommand in savedRaceRoutes) {
            let route = savedRaceRoutes[routeCommand];

            if (!route)
                continue;

            let ownerKey = raceCleanToken(
                route.ownerKey || route.owner || "",
                "player"
            );

            if (ownerKey !== mine)
                continue;

            if (raceCleanToken(route.name || "", "") === wantedName) {
                command = routeCommand;
                break;
            }
        }
    }

    if (!command || !savedRaceRoutes[command])
        return null;

    return savedRaceRoutes[command];
}

function ivForkliftRaceGrid(start, index) {
    let lane = index % 4;
    let row = Math.floor(index / 4);

    return new Vec3(
        Number(start[0]) - row * 5.0,
        Number(start[1]) + (lane - 1.5) * 3.5,
        Number(start[2]) + 0.15
    );
}

function ivForkliftRaceDestroyVehicles() {
    for (let i = 0; i < ivForkliftRaceVehicles.length; i++) {
        try {
            if (ivForkliftRaceVehicles[i])
                destroyElement(ivForkliftRaceVehicles[i]);
        } catch (e) {}
    }

    ivForkliftRaceVehicles = [];
}

function ivForkliftRaceReset(cleanVehicles) {
    ivForkliftRaceBusy = false;
    ivForkliftRaceParticipants = {};
    ivForkliftRaceFinishOrder = 0;

    if (cleanVehicles)
        ivForkliftRaceDestroyVehicles();
}

function ivForkliftRaceOrdinal(n) {
    n = Number(n);

    if (n === 1) return "1st";
    if (n === 2) return "2nd";
    if (n === 3) return "3rd";

    return n + "th";
}

function ivForkliftRaceHandleFinish(client, elapsed) {
    if (!ivForkliftRaceBusy)
        return false;

    let k = ivForkliftRaceKey(client);
    let participant = ivForkliftRaceParticipants[k];

    if (!participant || participant.finished)
        return true;

    participant.finished = true;
    ivForkliftRaceFinishOrder++;

    message(
        ivForkliftRaceOrdinal(ivForkliftRaceFinishOrder) +
        " - " + client.name +
        " finished LIBERTY CITY FORKLIFT RACE in " +
        Number(elapsed).toFixed(2) + "s!",
        COLOUR_GREEN
    );

    let total = 0;
    let finished = 0;

    for (let keyName in ivForkliftRaceParticipants) {
        total++;

        if (ivForkliftRaceParticipants[keyName].finished)
            finished++;
    }

    if (total > 0 && finished >= total) {
        let generation = ivForkliftRaceGeneration;

        message(
            "Forklift race finished! Cleaning forklifts in 15 seconds.",
            COLOUR_YELLOW
        );

        ivForkliftRaceBusy = false;

        setTimeout(function() {
            if (generation !== ivForkliftRaceGeneration)
                return;

            ivForkliftRaceDestroyVehicles();
            ivForkliftRaceParticipants = {};
            ivForkliftRaceFinishOrder = 0;
        }, 15000);
    }

    return true;
}

function ivForkliftRaceCancelAll(showMessage) {
    if (
        !ivForkliftRaceBusy &&
        ivForkliftRaceVehicles.length === 0
    ) {
        return;
    }

    ivForkliftRaceGeneration++;
    ivForkliftRaceReset(true);

    if (showMessage)
        message(
            "GTA IV Forklift Race cancelled and forklifts removed.",
            COLOUR_YELLOW
        );
}

function ivForkliftRaceStart(starter, requestedRoute) {
    if (!starter)
        return;

    if (ivForkliftRaceBusy) {
        messageClient(
            "A Forklift Race is already running. Use /forkliftcancel.",
            starter,
            COLOUR_RED
        );
        return;
    }

    let routePoints = ivForkliftDefaultRoute;
    let raceLabel = "FRANCIS INTERNATIONAL AIRPORT FORKLIFT RACE";
    let rawRoute = String(requestedRoute || "").trim();

    // /forklift with no argument uses the uploaded racesiljo route.
    // race_routes.json is the canonical editable copy; the constant above
    // is only a fallback for builds/filesystems where loading fails.
    if (
        !rawRoute &&
        savedRaceRoutes.racesiljo &&
        savedRaceRoutes.racesiljo.points &&
        savedRaceRoutes.racesiljo.points.length >= 2
    ) {
        routePoints = savedRaceRoutes.racesiljo.points;
        raceLabel = "FRANCIS INTERNATIONAL AIRPORT FORKLIFT RACE / racesiljo";
    }

    if (rawRoute) {
        let saved =
            ivForkliftRaceFindSavedRoute(starter, rawRoute);

        if (!saved || !saved.points || saved.points.length < 2) {
            messageClient(
                "Saved race not found. Use /myraces or /races.",
                starter,
                COLOUR_RED
            );
            return;
        }

        routePoints = saved.points;
        raceLabel =
            "FRANCIS AIRPORT FORKLIFT RACE / " +
            (saved.name ? saved.name : saved.command);

        messageClient(
            "Using recorded route: /" + saved.command,
            starter,
            COLOUR_GREEN
        );
    }

    let clients = ivForkliftRaceEligibleClients();

    if (clients.length < 1) {
        messageClient(
            "No Free Roam players are available for Forklift Race.",
            starter,
            COLOUR_RED
        );
        return;
    }

    ivForkliftRaceDestroyVehicles();

    ivForkliftRaceBusy = true;
    ivForkliftRaceParticipants = {};
    ivForkliftRaceFinishOrder = 0;
    ivForkliftRaceGeneration++;

    let generation = ivForkliftRaceGeneration;
    let startPoint = routePoints[0];

    message(
        starter.name + " started " + raceLabel +
        " for " + clients.length + " player(s)! xD",
        COLOUR_YELLOW
    );

    for (let i = 0; i < clients.length; i++) {
        let c = clients[i];
        let pos = ivForkliftRaceGrid(startPoint, i);

        ivForkliftRaceParticipants[
            ivForkliftRaceKey(c)
        ] = {
            name: String(c.name || "player"),
            finished: false
        };

        try {
            triggerNetworkEvent("ivrace:cancelRace", c);
        } catch (e) {}

        // Do NOT call spawnPlayer() here. It recreates the player and can
        // briefly put them at a bad world Z while the distant airport area
        // is still streaming. The client creates the networked forklift,
        // loads the airport scene, snaps the vehicle onto the ground, then
        // warps the existing player straight into the driver seat.
        try {
            triggerNetworkEvent(
                "ivforklift:prepare",
                c,
                IV_FORKLIFT_MODEL,
                Number(pos.x),
                Number(pos.y),
                Number(pos.z),
                90.0
            );
        } catch (e) {
            messageClient(
                "Forklift client prepare failed: " + e,
                c,
                COLOUR_RED
            );
        }

        messageClient(
            "Race start: " +
            pos.x.toFixed(1) + ", " +
            pos.y.toFixed(1) + ", " +
            pos.z.toFixed(1) +
            " | local forklift loading... GO in 12 seconds!",
            c,
            COLOUR_YELLOW
        );
    }

    let countdown = [
        [9000, "3..."],
        [10000, "2..."],
        [11000, "1..."]
    ];

    for (let i = 0; i < countdown.length; i++) {
        let delay = countdown[i][0];
        let text = countdown[i][1];

        setTimeout(function() {
            if (
                !ivForkliftRaceBusy ||
                generation !== ivForkliftRaceGeneration
            ) {
                return;
            }

            let active = getClients();

            for (let j = 0; j < active.length; j++) {
                let c = active[j];

                if (
                    c &&
                    ivForkliftRaceParticipants[
                        ivForkliftRaceKey(c)
                    ]
                ) {
                    messageClient(text, c, COLOUR_YELLOW);
                }
            }
        }, delay);
    }

    setTimeout(function() {
        if (
            !ivForkliftRaceBusy ||
            generation !== ivForkliftRaceGeneration
        ) {
            return;
        }

        let payload = JSON.stringify(routePoints);

        let active = getClients();

        for (let i = 0; i < active.length; i++) {
            let c = active[i];

            if (!c || !c.player)
                continue;

            if (
                !ivForkliftRaceParticipants[
                    ivForkliftRaceKey(c)
                ]
            ) {
                continue;
            }

            triggerNetworkEvent(
                "ivrace:startRace",
                c,
                "forklift",
                raceLabel,
                payload,
                false
            );

            messageClient(
                "GO GO GO! FORKLIFT RACE xD",
                c,
                COLOUR_GREEN
            );
        }
    }, 12000);

    setTimeout(function() {
        if (
            !ivForkliftRaceBusy ||
            generation !== ivForkliftRaceGeneration
        ) {
            return;
        }

        message(
            "Forklift Race timed out. Cleaning forklifts.",
            COLOUR_YELLOW
        );

        let active = getClients();
        for (let i = 0; i < active.length; i++) {
            let c = active[i];
            if (
                c &&
                ivForkliftRaceParticipants[ivForkliftRaceKey(c)]
            ) {
                try { triggerNetworkEvent("ivrace:cancelRace", c); } catch (e) {}
            }
        }

        ivForkliftRaceReset(true);
    }, 360000);
}

addNetworkHandler("ivforklift:ready", function(client) {
    if (!client)
        return;

    if (!ivForkliftRaceParticipants[ivForkliftRaceKey(client)])
        return;

    messageClient(
        "Forklift client confirmed: model loaded and driver seated.",
        client,
        COLOUR_GREEN
    );
});

addCommandHandler("forklift", function(cmd, args, client) {
    ivForkliftRaceStart(client, args);
});

addCommandHandler("forkliftcancel", function(cmd, args, client) {
    ivForkliftRaceCancelAll(true);

    let clients = getClients();

    for (let i = 0; i < clients.length; i++)
        triggerNetworkEvent("ivrace:cancelRace", clients[i]);
});


// ============================================================
// F4 VEHICLE SPAWNER
// ============================================================

const vspBaseModels = [-1041692462,1063483177,108773431,-1097828879,418536135,-295689028,1821991593,-1896659641,-682211828,723973206,-2119578145,627033353,2016857647,1830407356,-227741703,-449022887,1264386590,-1685021548,1349725314,1923400478,1534326199,-825837129,-1758379524,-498054846,2006667053,1264341792,-344943009,-67282078,-2030171296,162883121,-1130810103,-1971955454,-685276541,-1883002148,-276900515,974744810,1026055242,-341892653,-1289722222,886934177,-37030056,-2124201592,1304597482,-1260881538,1348744438,-2077743597,-1590284256,131140572,1376298265,-1883869285,-1962071130,-1150599089,-322343873,1344573448,1723137093,970598228,-583281407,1777363799,1937616578,2006918058,884422927,486987393,1269098716,-808457413,1390084576,83136452,-1830458836,-1842748181,584879743,1203311498,-909201658,788045382,-570033273,2053223216,850991848,1075851868,-1987130134,-1346687836,-907477130,1353720154,675415136,-310465116,525509695,904750859,569305213,-2137348917,-119658072,-810318068,1677715180,1917016601,-1099960214,1171614426,1127131465,1938952078,148777611,1911513875,2046537925,-1627000575,-350085182,-1900572838,1747439474,627094268,1560980623,-713569950,1884962369,1491375716,583100975,-1932515764,-1961627517,-956048545,1208856469,1033245328,861409633,-1043459709,-488123221,1759673526,400514754,1064455782,290013743,837858166,-1660661558,353883353,2027357303,-845979911];
const vspTLADModels = [-1745203402,729783779,-1323100960,207497487,-2007026063,-1898120560,841808271,-14495224,972671128,-571009320,-114291515,-891462355,2006142190,-408052231,-1670998136,-1759858085,1265391242,-255678177,301427732,-159126838,802082487,-1606187161,-359167535,-77769032,-618617997];
const vspTBoGTModels = [729783779,1147287684,562680400,1123216662,1638119866,1337041428,1051281622,-304802106,-283209848,-1255452397,-1485523546,-1696146015,972671128,-789894171,-591610296,-114627507,1912215274,-1973172295,-34623805,301427732,55628203,-891462355,-140902153,1672195559,1265391242,-1670998136,788747387,-339587598,1044954915,944930284,-1731432653,-1205801634];
const vspAllowedModels = vspBaseModels.concat(vspTLADModels).concat(vspTBoGTModels);

function vspModelAllowedForEpisode(model, episode) {
    if (vspBaseModels.indexOf(model) !== -1)
        return true;

    episode = Number(episode);

    if (episode === 1)
        return vspTLADModels.indexOf(model) !== -1;

    if (episode === 2)
        return vspTBoGTModels.indexOf(model) !== -1;

    return false;
}

const vspLastSpawn = {};

addCommandHandler("vspawn", function(cmd, args, client) {
    triggerNetworkEvent("ivvsp:toggle", client);
});

addNetworkHandler("ivvsp:spawn", function(client, model) {
    if (!client || !client.player)
        return;

    model = Number(model);

    let episode = ivEpisodeState[key(client)];

    if (episode === undefined)
        episode = 0;

    if (
        !isFinite(model) ||
        vspAllowedModels.indexOf(model) === -1 ||
        !vspModelAllowedForEpisode(model, episode)
    ) {
        messageClient(
            "That vehicle is not available in your selected episode.",
            client,
            COLOUR_RED
        );
        return;
    }

    let spawnKey = String(client.name || "player").toLowerCase();
    let now = sdl.ticks;
    let last = vspLastSpawn[spawnKey] || 0;

    if ((now - last) < 650)
        return;

    vspLastSpawn[spawnKey] = now;

    // Use the proven client-native path for ALL F4 vehicles. Server-side
    // warpIntoVehicle() is ignored by this GTA IV client build, while
    // natives.warpCharIntoCar() is already confirmed to work for /forklift.
    // createVehicle2(..., true) keeps the spawned vehicle networked.
    try {
        let p = client.player.position;
        let heading = 0.0;
        try { heading = Number(client.player.heading) || 0.0; } catch (e) {}

        triggerNetworkEvent(
            "ivvsp:spawnLocalVehicle",
            client,
            model,
            Number(p.x),
            Number(p.y),
            Number(p.z),
            heading
        );
    } catch (e) {
        messageClient("Vehicle spawn failed: " + e, client, COLOUR_RED);
    }
});

function ivStartDaytime() {
    try {
        gta.time.hour = 12;
        gta.time.minute = 0;
        gta.time.second = 0;
    } catch (e) {}
}

ivStartDaytime();

addEventHandler("OnPlayerJoined", function(event, client) {
    setTimeout(function() {
        try {
            triggerNetworkEvent("ivworld:setDayStart", client);
        } catch (e) {}
    }, 900);
});

