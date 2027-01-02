"use strict";

// www.siljo-planet.net - GTA Vice City Missions v1

const MIN_MISSION = 1;
const MAX_MISSION = 97;
const MISSIONS_PER_PAGE = 12;
const VALID_SKINS = [1,2,3,4,5,6,7,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120,121,122,123,124,125,126,127,128,129,130,131,132,133,134,135,136,137,138,139,140,141,142,143,144,145,146,147,148,149,150,151,152,153,154,155,156,157,158,159,160,161,162,163,164,165,166,167,168,169,170,171,172,173,174,175,176,177,178,179,180,181,182,183,184,185,186,187];

const vehicleNames = {
    landstalker:130, idaho:131, stinger:132, linerunner:133, perennial:134,
    sentinel:135, rio:136, firetruck:137, trashmaster:138, stretch:139,
    manana:140, infernus:141, voodoo:142, pony:143, mule:144, cheetah:145,
    ambulance:146, fbi:147, moonbeam:148, esperanto:149, taxi:150,
    washington:151, bobcat:152, mrwhoopee:153, bfinjection:154, hunter:155,
    police:156, enforcer:157, securicar:158, banshee:159, predator:160,
    bus:161, rhino:162, barracks:163, cubanhermes:164, angel:166,
    coach:167, cabbie:168, stallion:169, rumpo:170, packer:173,
    sentinelxs:174, admiral:175, squalo:176, seasparrow:177, pizzaboy:178,
    gangburrito:179, speeder:182, reefer:183, tropic:184, flatbed:185,
    yankee:186, caddy:187, zebracab:188, skimmer:190, pcj600:191,
    faggio:192, freeway:193, glendale:196, oceanic:197, sanchez:198,
    sparrow:199, patriot:200, coastguard:202, dinghy:203, hermes:204,
    sabre:205, sabreturbo:206, phoenix:207, walton:208, regina:209,
    comet:210, deluxo:211, burrito:212, marquis:214, baggage:215,
    kaufmancab:216, maverick:217, vcnmaverick:218, rancher:219,
    fbirancher:220, virgo:221, greenwood:222, jetmax:223, hotring:224,
    sandking:225, blistacompact:226, policemaverick:227, boxville:228,
    benson:229, mesa:230, vcpdcheetah:236
};

const randomVehicleModels = [
    130,131,132,134,135,139,140,141,142,145,148,149,150,151,152,
    154,159,164,166,168,169,174,175,178,191,192,193,196,197,198,
    200,204,205,206,207,209,210,211,219,221,222,225,226,230,236
];

const blockedVehicleModels = {
    165:true, 171:true, 180:true, 181:true, 189:true, 194:true, 195:true, 231:true
};

const weaponNames = {
    brassknuckles:1, screwdriver:2, golfclub:3, nightstick:4, knife:5,
    bat:6, baseballbat:6, hammer:7, cleaver:8, machete:9, katana:10,
    chainsaw:11, grenade:12, remotegrenade:13, teargas:14, molotov:15,
    colt45:17, python:18, shotgun:19, spaz:20, stubby:21, tec9:22,
    uzi:23, ingram:24, mp5:25, m4:26, ruger:27, sniper:28,
    lasersniper:29, rpg:30, flamethrower:31, m60:32, minigun:33,
    camera:34, detonator:36
};

const playerSkinIndex = {};

let lastMissionId = 0;


const missionNames = {
    1: 'Initial',
    2: 'Intro',
    3: 'An Old Friend',
    4: 'The Party',
    5: 'Back Alley Brawl',
    6: 'Jury Fury',
    7: 'Riot',
    8: 'Treacherous Swine',
    9: 'Mall Shootout',
    10: 'Guardian Angels',
    11: 'Sir, Yes Sir!',
    12: 'All Hands On Deck!',
    13: 'The Chase',
    14: "Phnom Penh '86",
    15: 'The Fastest Boat',
    16: 'Supply & Demand',
    17: 'Rub Out',
    18: 'Death Row',
    19: 'Four Iron',
    20: 'Demolition Man',
    21: 'Two Bit Hit',
    22: 'No Escape?',
    23: 'The Shootist',
    24: 'The Driver',
    25: 'The Job',
    26: 'Gun Runner',
    27: 'Boomshine Saigon',
    28: 'Recruitment Drive',
    29: 'Dildo Dodo',
    30: "Martha's Mug Shot",
    31: 'G-spotlight',
    32: 'Shakedown',
    33: 'Bar Brawl',
    34: 'Cop Land',
    35: 'Spilling the Beans',
    36: 'Hit the Courier',
    37: 'Printworks Buy',
    38: 'Sunshine Autos',
    39: 'Interglobal Films Buy',
    40: 'Cherry Popper Icecreams Buy',
    41: 'Kaufman Cabs Buy',
    42: 'Malibu Club Buy',
    43: 'The Boatyard Buy',
    44: 'Pole Position Club Buy',
    45: 'El Swanko Casa Buy',
    46: 'Links View Apartment Buy',
    47: 'Hyman Condo Buy',
    48: 'Ocean Heighs Aprt. Buy',
    49: '1102 Washington Street Buy',
    50: 'Vice Point Buy',
    51: 'Skumole Shack Buy',
    52: 'Cap the Collector',
    53: 'Keep your Friends Close...',
    54: 'Alloy Wheels of Steel',
    55: 'Messing with the Man',
    56: 'Hog Tied',
    57: 'Stunt Boat Challenge',
    58: 'Cannon Fodder',
    59: 'Naval Engagement',
    60: 'Trojan Voodoo',
    61: 'Juju Scramble',
    62: 'Bombs Away!',
    63: "Dirty Lickin's",
    64: 'Love Juice',
    65: 'Psycho Killer',
    66: 'Publicity Tour',
    67: 'Weapon Range',
    68: 'Road Kill',
    69: 'Waste the Wife',
    70: 'Autocide',
    71: 'Check Out at the Check In',
    72: 'Loose Ends',
    73: 'V.I.P.',
    74: 'Friendly Rivalry',
    75: 'Cabmaggedon',
    76: 'TAXI DRIVER',
    77: 'PARAMEDIC',
    78: 'FIREFIGHTER',
    79: 'VIGILANTE',
    80: 'HOTRING',
    81: 'BLOODRING',
    82: 'DIRTRING',
    83: 'Sunshine Autos Races',
    84: 'Distribution',
    85: 'Downtown Chopper Checkpoint',
    86: 'Ocean Beach Chopper Checkpoint',
    87: 'Vice Point Chopper Checkpoint',
    88: 'Little Haiti Chopper Checkpoint',
    89: 'Trial by Dirt',
    90: 'Test Track',
    91: 'PCJ Playground',
    92: 'Cone Crazy',
    93: 'PIZZA BOY',
    94: 'RC Raider Pickup',
    95: 'RC Bandit Race',
    96: 'RC Baron Race',
    97: 'Checkpoint Charlie'
};

// IDs that exist in Vice City's SCM mission table but are not useful as
// normal co-op missions in this launcher.
const blockedMissions = {
    1: "INTRO / INTERNAL",
    2: "INTRO / INTERNAL",
    3: "INTRO / SETUP",

    37: "PROPERTY BUY",
    38: "PROPERTY BUY",
    39: "PROPERTY BUY",
    40: "PROPERTY BUY",
    41: "PROPERTY BUY",
    42: "PROPERTY BUY",
    43: "PROPERTY BUY",
    44: "PROPERTY BUY",
    45: "PROPERTY BUY",
    46: "PROPERTY BUY",
    47: "PROPERTY BUY",
    48: "PROPERTY BUY",
    49: "PROPERTY BUY",
    50: "PROPERTY BUY",
    51: "PROPERTY BUY"
};

function missionStatus(id) {
    return blockedMissions[id] || "PLAYABLE";
}

function isMissionBlocked(id) {
    return blockedMissions[id] !== undefined;
}




function cleanItemName(value) {
    return String(value || "")
        .toLowerCase()
        .replace(/[\s_\-.'#]/g, "");
}

function resolveVehicleModel(value) {
    let raw = String(value || "").trim();

    if (/^\d+$/.test(raw)) {
        let id = parseInt(raw, 10);

        if (id >= 130 && id <= 236 && !blockedVehicleModels[id])
            return id;

        return -1;
    }

    let name = cleanItemName(raw);
    return vehicleNames[name] !== undefined ? vehicleNames[name] : -1;
}

function spawnVehicleNearPlayer(client, model) {
    if (!client || !client.player)
        return false;

    try {
        let p = client.player.position;
        gta.createVehicle(
            model,
            new Vec3(p.x + 5.0, p.y + 1.5, p.z + 1.0)
        );
        return true;
    } catch (e) {
        messageClient("Vehicle spawn failed: " + e, client, COLOUR_RED);
        return false;
    }
}

function resolveWeaponId(value) {
    let raw = String(value || "").trim();

    if (/^\d+$/.test(raw)) {
        let id = parseInt(raw, 10);

        if ((id >= 1 && id <= 34) || id === 36)
            return id;

        return -1;
    }

    let name = cleanItemName(raw);
    return weaponNames[name] !== undefined ? weaponNames[name] : -1;
}

function giveBasicWeapons(client) {
    if (!client || !client.player)
        return;

    client.player.giveWeapon(17, 250, true);   // Colt .45
    client.player.giveWeapon(19, 100, false);  // Shotgun
    client.player.giveWeapon(25, 500, false);  // MP5
    client.player.giveWeapon(26, 400, false);  // M4
}

function giveHeavyWeapons(client) {
    if (!client || !client.player)
        return;

    giveBasicWeapons(client);

    client.player.giveWeapon(28, 80, false);    // Sniper
    client.player.giveWeapon(30, 20, false);    // RPG
    client.player.giveWeapon(32, 600, false);   // M60
    client.player.giveWeapon(33, 1200, false);  // Minigun
}

function playerKey(client) {
    return String(client && client.name ? client.name : "player").toLowerCase();
}

function isValidSkin(id) {
    for (let i = 0; i < VALID_SKINS.length; i++) {
        if (VALID_SKINS[i] === id) return true;
    }
    return false;
}

function changeSkin(client, skinId) {
    if (!client || !client.player) return;

    if (!isValidSkin(skinId)) {
        messageClient(
            "Invalid Vice City skin ID. Use /skins or /randomskin.",
            client,
            COLOUR_RED
        );
        return;
    }

    let p = client.player.position;
    let heading = 0;

    try { heading = client.player.heading; } catch (e) {}

    spawnPlayer(client, [p.x, p.y, p.z + 0.2], heading, skinId);
    fadeCamera(client, true);

    let idx = VALID_SKINS.indexOf(skinId);
    if (idx >= 0) playerSkinIndex[playerKey(client)] = idx;

    messageClient("Skin changed to ID " + skinId + ".", client, COLOUR_GREEN);
}

function cycleSkin(client) {
    let key = playerKey(client);
    let idx = playerSkinIndex[key];

    if (idx === undefined || idx === null)
        idx = -1;

    idx = (idx + 1) % VALID_SKINS.length;
    playerSkinIndex[key] = idx;

    changeSkin(client, VALID_SKINS[idx]);
}

function randomSkin(client) {
    let idx = Math.floor(Math.random() * VALID_SKINS.length);
    playerSkinIndex[playerKey(client)] = idx;
    changeSkin(client, VALID_SKINS[idx]);
}

function randomPlayableMission() {
    let ids = [];

    for (let id = MIN_MISSION; id <= MAX_MISSION; id++) {
        if (!isMissionBlocked(id))
            ids.push(id);
    }

    return ids[Math.floor(Math.random() * ids.length)];
}


function teleportTo(client, pos, name) {
    if (!client || !client.player)
        return;

    try {
        let target = client.player;

        if (client.player.vehicle)
            target = client.player.vehicle;

        target.position = new Vec3(pos[0], pos[1], pos[2] + 1.0);

        try {
            target.velocity = new Vec3(0.0, 0.0, 0.0);
        } catch (e) {}

        messageClient("Teleported to " + name + ".", client, COLOUR_GREEN);
    } catch (e) {
        messageClient("Teleport failed: " + e, client, COLOUR_RED);
    }
}

function respawnPlayer(client) {
    if (server.game != GAME_GTA_VC)
        return;

    // Default Vice City spawn used by the stock GTAC freeroam resource.
    spawnPlayer(client, [-592.0, 670.0, 11.0], 0, 0);
    fadeCamera(client, true);
}

function missionName(id) {
    return missionNames[id] || ("Mission " + id);
}

function showHelp(client) {
    messageClient("=== www.siljo-planet.net - GTA VC MISSIONS ===", client, COLOUR_YELLOW);
    messageClient("/mission <id> - start a playable mission for everybody", client, COLOUR_GREEN);
    messageClient("/cancelmission - cancel current mission", client, COLOUR_GREEN);
    messageClient("/missionlist [page] - list missions + status", client, COLOUR_GREEN);
    messageClient("/missioninfo <id> - show mission name", client, COLOUR_GREEN);
    messageClient("/randommission - start a random playable mission", client, COLOUR_GREEN);
    messageClient("/restartmission - restart the last selected mission", client, COLOUR_GREEN);
    messageClient("/skin <id> /randomskin /skins - change character skin", client, COLOUR_GREEN);
    messageClient("F1 - help   F2 - next skin", client, COLOUR_YELLOW);
    messageClient("/respawn - respawn at Vice City start", client, COLOUR_GREEN);
    messageClient("/help - show this help", client, COLOUR_GREEN);
}

function showMissionList(client, page) {
    const totalPages = Math.ceil(MAX_MISSION / MISSIONS_PER_PAGE);

    page = parseInt(page, 10);
    if (isNaN(page)) page = 1;
    if (page < 1) page = 1;
    if (page > totalPages) page = totalPages;

    const start = ((page - 1) * MISSIONS_PER_PAGE) + 1;
    const end = Math.min(start + MISSIONS_PER_PAGE - 1, MAX_MISSION);

    messageClient(
        "=== VC MISSIONS " + start + "-" + end + " / page " + page + "/" + totalPages + " ===",
        client,
        COLOUR_YELLOW
    );

    for (let id = start; id <= end; id++) {
        let status = missionStatus(id);
        let prefix = status === "PLAYABLE" ? "" : "[" + status + "] ";
        let colour = status === "PLAYABLE" ? COLOUR_GREEN : COLOUR_YELLOW;
        messageClient(id + " - " + prefix + missionName(id), client, colour);
    }

    if (page < totalPages)
        messageClient("Next: /missionlist " + (page + 1), client, COLOUR_YELLOW);
}

addEventHandler("OnPlayerJoined", function(event, client) {
    respawnPlayer(client);

    messageClient(
        "Welcome to www.siljo-planet.net GTA Vice City Missions!",
        client,
        COLOUR_GREEN
    );
    messageClient("Press F1 for help or use /missionlist", client, COLOUR_YELLOW);
    messageClient("Safe VC reverse assist is enabled. Use /reversefix to toggle it.", client, COLOUR_YELLOW);
});

addCommandHandler("help", function(cmd, args, client) {
    triggerNetworkEvent("vcmissions:showHelp", client);
});

addCommandHandler("reversefix", function(cmd, args, client) {
    triggerNetworkEvent("vcmissions:toggleReverseAssist", client);
    messageClient("Reverse assist only acts after reverse is held and a road car remains stuck.", client, COLOUR_YELLOW);
});

addCommandHandler("reverseassist", function(cmd, args, client) {
    triggerNetworkEvent("vcmissions:toggleReverseAssist", client);
    messageClient("Reverse assist only acts after reverse is held and a road car remains stuck.", client, COLOUR_YELLOW);
});

addCommandHandler("respawn", function(cmd, args, client) {
    spCancel(client);
    respawnPlayer(client);
    messageClient("Respawned.", client, COLOUR_GREEN);
});

addCommandHandler("mission", function(cmd, args, client) {
    const id = parseInt(String(args || "").trim(), 10);

    if (isNaN(id)) {
        messageClient("Usage: /mission <1-97>  Example: /mission 4", client, COLOUR_YELLOW);
        return;
    }

    if (id < MIN_MISSION || id > MAX_MISSION) {
        messageClient("Vice City mission ID must be between 1 and 97.", client, COLOUR_RED);
        return;
    }

    if (isMissionBlocked(id)) {
        messageClient(
            "Mission " + id + " (" + missionName(id) + ") is marked [" +
            missionStatus(id) + "] and is disabled in the co-op launcher.",
            client,
            COLOUR_YELLOW
        );

        if (id >= 1 && id <= 3) {
            messageClient(
                "Use /mission 4 (The Party) as the first normal playable story mission.",
                client,
                COLOUR_GREEN
            );
        } else if (id >= 37 && id <= 51) {
            messageClient(
                "This ID is a property/asset purchase script, not a normal gameplay mission.",
                client,
                COLOUR_YELLOW
            );
        }

        return;
    }

    lastMissionId = id;

    message(
        client.name + " started mission " + id + ": " + missionName(id),
        COLOUR_GREEN
    );

    // Only primitive args; avoids netobject serialization problems.
    triggerNetworkEvent("vcmissions:start", null, id);
});

addCommandHandler("cancelmission", function(cmd, args, client) {
    message(client.name + " cancelled the current mission.", COLOUR_YELLOW);
    triggerNetworkEvent("vcmissions:cancel", null);
});

addCommandHandler("missionlist", function(cmd, args, client) {
    showMissionList(client, String(args || "").trim());
});

addCommandHandler("missioninfo", function(cmd, args, client) {
    const id = parseInt(String(args || "").trim(), 10);

    if (isNaN(id) || id < MIN_MISSION || id > MAX_MISSION) {
        messageClient("Usage: /missioninfo <1-97>", client, COLOUR_YELLOW);
        return;
    }

    let status = missionStatus(id);

    messageClient(
        "Mission " + id + ": " + missionName(id) + " [" + status + "]",
        client,
        status === "PLAYABLE" ? COLOUR_GREEN : COLOUR_YELLOW
    );

    if (id >= 37 && id <= 51) {
        messageClient(
            "Property/asset purchase script - disabled for co-op mission launching.",
            client,
            COLOUR_YELLOW
        );
    }
});



addCommandHandler("locations", function(cmd, args, client) {
    messageClient("=== VICE CITY TELEPORTS ===", client, COLOUR_YELLOW);
    messageClient("/oceanbeach - Ocean Beach", client, COLOUR_GREEN);
    messageClient("/vicepoint - Vice Point", client, COLOUR_GREEN);
    messageClient("/downtown - Downtown", client, COLOUR_GREEN);
    messageClient("/littlehavana - Little Havana", client, COLOUR_GREEN);
    messageClient("/airport - Escobar International Airport", client, COLOUR_GREEN);
});

addCommandHandler("oceanbeach", function(cmd, args, client) {
    teleportTo(client, [160.57, -1328.51, 10.37], "Ocean Beach");
});

addCommandHandler("vicepoint", function(cmd, args, client) {
    teleportTo(client, [428.77, 310.86, 11.56], "Vice Point");
});

addCommandHandler("downtown", function(cmd, args, client) {
    teleportTo(client, [-385.70, 1008.29, 9.99], "Downtown");
});

addCommandHandler("littlehavana", function(cmd, args, client) {
    teleportTo(client, [-1128.27, -593.15, 11.56], "Little Havana");
});

addCommandHandler("airport", function(cmd, args, client) {
    teleportTo(client, [-1432.89, -780.50, 14.79], "Escobar International Airport");
});


addCommandHandler("weapons", function(cmd, args, client) {
    try {
        giveBasicWeapons(client);
        messageClient("Basic weapon loadout received.", client, COLOUR_GREEN);
    } catch (e) {
        messageClient("Weapon loadout failed: " + e, client, COLOUR_RED);
    }
});

addCommandHandler("heavy", function(cmd, args, client) {
    try {
        giveHeavyWeapons(client);
        messageClient("Heavy weapon loadout received.", client, COLOUR_GREEN);
    } catch (e) {
        messageClient("Heavy loadout failed: " + e, client, COLOUR_RED);
    }
});

addCommandHandler("weapon", function(cmd, args, client) {
    let parts = String(args || "").trim().split(/\s+/);

    if (!parts[0]) {
        messageClient("Usage: /weapon <name|id> [ammo]", client, COLOUR_YELLOW);
        return;
    }

    let id = resolveWeaponId(parts[0]);

    if (id < 0) {
        messageClient("Unknown weapon. Type /weaponlist.", client, COLOUR_RED);
        return;
    }

    let ammo = parseInt(parts[1], 10);
    if (isNaN(ammo)) ammo = 250;
    if (ammo < 1) ammo = 1;
    if (ammo > 5000) ammo = 5000;

    try {
        client.player.giveWeapon(id, ammo, true);
        messageClient(
            "Weapon " + id + " received with " + ammo + " ammo.",
            client,
            COLOUR_GREEN
        );
    } catch (e) {
        messageClient("Weapon spawn failed: " + e, client, COLOUR_RED);
    }
});

addCommandHandler("weaponlist", function(cmd, args, client) {
    messageClient("=== VICE CITY WEAPONS ===", client, COLOUR_YELLOW);
    messageClient("17 colt45 | 18 python | 19 shotgun | 20 spaz | 21 stubby", client, COLOUR_GREEN);
    messageClient("22 tec9 | 23 uzi | 24 ingram | 25 mp5 | 26 m4 | 27 ruger", client, COLOUR_GREEN);
    messageClient("28 sniper | 29 lasersniper | 30 rpg | 31 flamethrower", client, COLOUR_GREEN);
    messageClient("32 m60 | 33 minigun | 12 grenade | 15 molotov", client, COLOUR_GREEN);
    messageClient("Use: /weapon <name|id> [ammo]", client, COLOUR_YELLOW);
});

addCommandHandler("car", function(cmd, args, client) {
    let raw = String(args || "").trim();

    if (!raw) {
        messageClient("Usage: /car <name|id>. Type /garage.", client, COLOUR_YELLOW);
        return;
    }

    let model = resolveVehicleModel(raw);

    if (model < 0) {
        messageClient(
            "Unknown/unsupported vehicle. Type /garage.",
            client,
            COLOUR_RED
        );
        return;
    }

    if (spawnVehicleNearPlayer(client, model)) {
        messageClient("Vehicle " + model + " spawned.", client, COLOUR_GREEN);
    }
});

addCommandHandler("randomcar", function(cmd, args, client) {
    let model = randomVehicleModels[
        Math.floor(Math.random() * randomVehicleModels.length)
    ];

    if (spawnVehicleNearPlayer(client, model))
        messageClient("Random vehicle " + model + " spawned.", client, COLOUR_GREEN);
});

addCommandHandler("garage", function(cmd, args, client) {
    messageClient("=== VICE CITY GARAGE ===", client, COLOUR_YELLOW);
    messageClient("Cars: infernus cheetah banshee stinger comet deluxo phoenix", client, COLOUR_GREEN);
    messageClient("More: sentinel sentinelxs admiral sabreturbo sandking patriot", client, COLOUR_GREEN);
    messageClient("Bikes: pcj600 sanchez freeway faggio angel pizzaboy", client, COLOUR_GREEN);
    messageClient("Air: hunter maverick sparrow seasparrow skimmer", client, COLOUR_GREEN);
    messageClient("Special: rhino police vcpdcheetah ambulance firetruck", client, COLOUR_GREEN);
    messageClient("Or use a model ID, e.g. /car 191. /randomcar for random.", client, COLOUR_YELLOW);
});

addCommandHandler("skin", function(cmd, args, client) {
    const id = parseInt(String(args || "").trim(), 10);

    if (isNaN(id)) {
        messageClient("Usage: /skin <id>  Example: /skin 161", client, COLOUR_YELLOW);
        return;
    }

    changeSkin(client, id);
});

addCommandHandler("randomskin", function(cmd, args, client) {
    randomSkin(client);
});

addCommandHandler("skins", function(cmd, args, client) {
    messageClient("Vice City skin IDs: 1-187, except ID 8.", client, COLOUR_YELLOW);
    messageClient("Examples: 1 Police, 29 Haitian, 83 Cuban, 116 Lance, 161 Tommy.", client, COLOUR_GREEN);
    messageClient("Use /skin <id>, /randomskin, or press F2.", client, COLOUR_GREEN);
});

addCommandHandler("randommission", function(cmd, args, client) {
    const id = randomPlayableMission();

    lastMissionId = id;

    message(
        client.name + " started random mission " + id + ": " + missionName(id),
        COLOUR_GREEN
    );

    triggerNetworkEvent("vcmissions:start", null, id);
});

addCommandHandler("restartmission", function(cmd, args, client) {
    if (!lastMissionId || isMissionBlocked(lastMissionId)) {
        messageClient("No playable mission has been selected yet.", client, COLOUR_YELLOW);
        return;
    }

    message(
        client.name + " restarted mission " + lastMissionId + ": " +
        missionName(lastMissionId),
        COLOUR_YELLOW
    );

    triggerNetworkEvent("vcmissions:start", null, lastMissionId);
});

// Server-side key binds are more reliable across GTAC game builds.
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
    raceplay:true, gtarace:true, racecancel:true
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
        if (Math.abs(x) > 10000 || Math.abs(y) > 10000 || z < -1000 || z > 3000) return false;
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
            "vcrace:startRace",
            c,
            route.command,
            raceDisplayName(route),
            payload,
            gtaRace === true
        );

        if (gtaRace === true) {
            try { giveBasicWeapons(c); } catch (e) {}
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
    triggerNetworkEvent("vcrace:recordStart", client);
});

addCommandHandler("racestop", function(cmd, args, client) {
    triggerNetworkEvent("vcrace:recordStop", client);
});

addCommandHandler("raceclear", function(cmd, args, client) {
    triggerNetworkEvent("vcrace:recordClear", client);
});

addCommandHandler("racesave", function(cmd, args, client) {
    triggerNetworkEvent("vcrace:requestRouteUpload", client, String(args || "").trim());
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
        triggerNetworkEvent("vcrace:cancelRace", clients[i]);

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

addNetworkHandler("vcrace:saveRouteUpload", function(client, requestedName, jsonPayload) {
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
            Math.abs(x) > 10000 || Math.abs(y) > 10000 ||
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

addNetworkHandler("vcrace:finishRace", function(client, command, gtaRace, elapsed) {
    elapsed = Number(elapsed);
    if (!isFinite(elapsed) || elapsed < 0 || elapsed > 86400) return;

    message(
        client.name + " finished " + (gtaRace ? "GTA Race" : "Race") +
        " /" + raceCleanToken(command, "race") +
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
        name: "Downtown",
        spawns: [
            [-385.7,1008.3,11.0],[-370.0,1024.0,11.0],
            [-402.0,992.0,11.0],[-352.0,980.0,11.0]
        ],
        red: [
            [-402.0,992.0,11.0],[-395.0,1000.0,11.0]
        ],
        blue: [
            [-352.0,1025.0,11.0],[-360.0,1018.0,11.0]
        ]
    },
    2: {
        name: "Little Havana",
        spawns: [
            [-1128.3,-593.2,12.6],[-1110.0,-580.0,12.0],
            [-1146.0,-610.0,12.0],[-1095.0,-620.0,12.0]
        ],
        red: [
            [-1146.0,-610.0,12.0],[-1138.0,-603.0,12.0]
        ],
        blue: [
            [-1095.0,-620.0,12.0],[-1104.0,-612.0,12.0]
        ]
    },
    3: {
        name: "Ocean Beach",
        spawns: [
            [160.6,-1328.5,11.4],[180.0,-1315.0,11.0],
            [140.0,-1343.0,11.0],[205.0,-1360.0,11.0]
        ],
        red: [
            [140.0,-1343.0,11.0],[150.0,-1337.0,11.0]
        ],
        blue: [
            [205.0,-1360.0,11.0],[195.0,-1352.0,11.0]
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
        return client.player ? client.player.skin : 0;
    } catch (e) {}

    return 0;
}

function modeSendLoadout(client) {
    let k = modeKey(client);
    let mode = modePlayers[k] || MODE_FREE;
    let level = modeGunLevel[k] || 0;

    setTimeout(function() {
        try {
            triggerNetworkEvent("vcmode:setLoadout", client, mode, level);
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

    fadeCamera(client, true);

    try {
        client.player.health = 100.0;
        client.player.armour =
            mode === MODE_GUNGAME ? 0.0 :
            (mode === MODE_TDM ? 50.0 : 35.0);
    } catch (e) {}

    modeSendLoadout(client);

    triggerNetworkEvent(
        "vcmode:modeChanged",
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

    triggerNetworkEvent("vcmode:modeChanged", client, MODE_FREE, "", "");
    triggerNetworkEvent("vcmode:setLoadout", client, MODE_FREE, 0);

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
        "vcmode:showScore",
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

// Siljo Planet: automatic non-PvP respawn. Each timer belongs to one client.
const spPending = [];
function spCancel(client) {
    for (let i = spPending.length - 1; i >= 0; --i) {
        if (spPending[i].client === client) spPending.splice(i, 1);
    }
}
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
function spQueue(client, ped) {
    spCancel(client);
    const ticket = { client: client };
    spPending.push(ticket);
    setTimeout(function() {
        const i = spPending.indexOf(ticket);
        if (i < 0) return;
        spPending.splice(i, 1);
        try {
            const clients = getClients();
            let online = false;
            for (let j = 0; j < clients.length; ++j) {
                if (clients[j] === client) online = true;
            }
            if (!online || (client.player && client.player !== ped)) return;
            if ((modePlayers[modeKey(client)] || MODE_FREE) !== MODE_FREE) return;
            respawnPlayer(client);
        } catch (e) {
            console.log("[AutoRespawn] " + e);
        }
    }, 2000);
}
// End automatic non-PvP respawn.

addEventHandler("OnPedWasted", function(event, wastedPed, attackerEntity, weapon, pedPiece) {
    let victim = spVictim(wastedPed);
    if (!victim) return;

    let vk = modeKey(victim);
    let victimMode = modePlayers[vk] || MODE_FREE;

    if (victimMode === MODE_FREE) {
        spQueue(victim, wastedPed);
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

addNetworkHandler("vcmode:requestScore", function(client) {
    modeShowScore(client);
});


// ============================================================
// F4 VEHICLE SPAWNER
// ============================================================

const vspAllowedModels = [132,141,145,159,174,206,207,210,211,224,232,233,236,130,131,134,135,139,140,142,149,151,152,169,172,175,196,197,201,204,205,208,209,219,221,222,225,226,230,234,235,166,178,191,192,193,198,133,138,143,144,148,170,173,179,185,186,189,212,213,228,229,137,146,147,156,157,158,162,163,220,150,153,161,167,168,187,188,215,216,136,160,176,182,183,184,202,203,214,223,155,177,190,199,217,218,227,154,164,200];
const vspLastSpawn = {};

addCommandHandler("vspawn", function(cmd, args, client) {
    triggerNetworkEvent("vcvsp:toggle", client);
});

addNetworkHandler("vcvsp:spawn", function(client, model) {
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

