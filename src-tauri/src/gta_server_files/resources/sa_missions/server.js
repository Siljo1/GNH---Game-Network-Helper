"use strict";

// www.siljo-planet.net - GTA San Andreas Missions v1

const MIN_MISSION = 0;
const MAX_MISSION = 150;
const MISSIONS_PER_PAGE = 15;
const VALID_SKINS = [0,1,2,7,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,66,67,68,69,70,71,72,73,75,76,77,78,79,80,81,82,83,84,85,87,88,89,90,91,92,93,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,118,120,121,122,123,124,125,126,127,128,129,130,131,132,133,134,135,136,137,138,139,140,141,142,143,144,145,146,147,148,150,151,152,153,154,155,156,157,158,159,160,161,162,163,164,165,166,167,168,169,170,171,172,173,174,175,176,177,178,179,180,181,182,183,184,185,186,187,188,189,190,191,192,193,194,195,196,197,198,199,200,201,202,203,204,205,206,207,209,210,211,212,213,214,215,216,217,218,219,220,221,222,223,224,225,226,227,228,229,230,231,232,233,234,235,236,237,238,239,240,241,242,243,244,245,246,247,248,249,250,251,252,253,254,255,256,257,258,259,260,261,262,263,264,265,266,267,268,269,270,271,272,274,275,276,277,278,279,280,281,282,283,284,285,286,287,288,290,291,292,293,294,295,296,297,298,299,300,301,302,303,304,305,306,307,308,309,310,311,312];


const vehicleNames = {
    landstalker:400, bravura:401, buffalo:402, linerunner:403, perennial:404,
    sentinel:405, dumper:406, firetruck:407, trashmaster:408, stretch:409,
    manana:410, infernus:411, voodoo:412, pony:413, mule:414, cheetah:415,
    ambulance:416, leviathan:417, moonbeam:418, esperanto:419, taxi:420,
    washington:421, bobcat:422, mrwhoopee:423, bfinjection:424, hunter:425,
    premier:426, enforcer:427, securicar:428, banshee:429, predator:430,
    bus:431, rhino:432, barracks:433, hotknife:434, previon:436, coach:437,
    cabbie:438, stallion:439, rumpo:440, packer:443, monster:444,
    admiral:445, squalo:446, seasparrow:447, pizzaboy:448, turismo:451,
    speeder:452, reefer:453, tropic:454, flatbed:455, yankee:456,
    caddy:457, skimmer:460, pcj600:461, faggio:462, freeway:463,
    glendale:466, oceanic:467, sanchez:468, sparrow:469, patriot:470,
    quad:471, coastguard:472, dinghy:473, hermes:474, sabre:475,
    rustler:476, zr350:477, walton:478, regina:479, comet:480, bmx:481,
    burrito:482, camper:483, marquis:484, dozer:486, maverick:487,
    rancher:489, fbirancher:490, virgo:491, greenwood:492, jetmax:493,
    hotring:494, sandking:495, blistacompact:496, policemaverick:497,
    boxville:498, benson:499, mesa:500, supergt:506, bike:509,
    mountainbike:510, beagle:511, cropduster:512, stunt:513, tanker:514,
    roadtrain:515, shamal:519, hydra:520, fcr900:521, nrg500:522,
    hpv1000:523, towtruck:525, feltzer:533, remington:534, slamvan:535,
    blade:536, vortex:539, bullet:541, hustler:545, cargobob:548,
    tampa:549, yosemite:554, windsor:555, uranus:558, jester:559,
    sultan:560, elegy:562, flash:565, tahoma:566, savanna:567,
    bandito:568, kart:571, dune:573, broadway:575, tornado:576,
    at400:577, huntley:579, bf400:581, wayfarer:586, euros:587,
    club:589, andromada:592, dodo:593, launch:595, lspd:596,
    sfpd:597, lvpd:598, policeranger:599, picador:600, swat:601,
    alpha:602, phoenix:603
};

const randomVehicleModels = [
    400,401,402,404,405,409,410,411,412,415,418,419,420,421,422,424,
    426,429,434,436,438,439,444,445,451,457,461,462,463,466,467,468,
    470,471,474,475,477,478,479,480,481,482,489,491,492,494,495,496,
    500,506,509,510,521,522,526,527,529,533,534,535,536,540,541,542,
    543,545,546,547,549,550,551,554,555,558,559,560,561,562,565,566,
    567,568,571,575,576,579,581,585,586,587,589,600,602,603
];

const blockedVehicleModels = {
    435:true, 441:true, 449:true, 450:true, 464:true, 465:true, 501:true,
    537:true, 538:true, 564:true, 569:true, 570:true, 584:true, 590:true,
    591:true, 594:true, 606:true, 607:true, 608:true, 610:true, 611:true
};

const weaponNames = {
    brassknuckles:1, golfclub:2, nightstick:3, knife:4, bat:5,
    baseballbat:5, shovel:6, poolcue:7, katana:8, chainsaw:9,
    grenade:16, teargas:17, molotov:18, "9mm":22, pistol:22,
    silenced:23, deagle:24, deserteagle:24, shotgun:25, sawnoff:26,
    combatshotgun:27, uzi:28, mp5:29, ak47:30, m4:31, tec9:32,
    rifle:33, sniper:34, rpg:35, heatseeker:36, flamethrower:37,
    minigun:38, satchel:39, detonator:40, spraycan:41,
    fireextinguisher:42, camera:43, nightvision:44, thermal:45,
    parachute:46
};

const playerSkinIndex = {};
let lastMissionId = -1;

const missionNames = {
    0: 'Initial 1',
    1: 'Initial 2',
    2: 'Intro',
    3: 'Video Game: They Crawled From Uranus',
    4: 'Video Game: Dualuty',
    5: 'Video Game: Go Go Space Monkey',
    6: "Video Game: Let's Get Ready To Bumble",
    7: 'Video Game: Inside Track Betting',
    8: 'Pool',
    9: 'Lowrider (Bet And Dance)',
    10: 'Beefy Baron',
    11: 'Big Smoke',
    12: 'Ryder',
    13: 'Tagging Up Turf',
    14: 'Cleaning The Hood',
    15: 'Drive-Thru',
    16: "Nines And AK's",
    17: 'Drive-By',
    18: "Sweet's Girl",
    19: 'Cesar Vialpando',
    20: 'Los Sepulcros',
    21: 'Doberman',
    22: 'Burning Desire',
    23: 'Gray Imports',
    24: 'Home Invasion',
    25: 'Catalyst',
    26: 'Robbing Uncle Sam',
    27: 'OG Loc',
    28: 'Running Dog',
    29: 'Wrong Side of the Tracks',
    30: 'Just Business',
    31: "Life's a Beach",
    32: "Madd Dogg's Rhymes",
    33: 'Management Issues',
    34: 'House Party',
    35: 'Race Tournament / 8-track / Dirt Track',
    36: 'Lowrider (High Stakes)',
    37: 'Reuniting The Families',
    38: 'The Green Sabre',
    39: 'Badlands',
    40: 'First Date',
    41: 'Local Liquor Store',
    42: 'Small Town Bank',
    43: 'Tanker Commander',
    44: 'Against All Odds',
    45: 'King in Exile',
    46: 'Body Harvest',
    47: 'Are you going to San Fierro?',
    48: 'Wu Zi Mu / Farewell, My Love...',
    49: 'Wear Flowers In Your Hair',
    50: 'Deconstruction',
    51: '555 WE TIP',
    52: 'Snail Trail',
    53: 'Mountain Cloud Boys',
    54: 'Ran Fa Li',
    55: 'Lure',
    56: 'Amphibious Assault',
    57: 'The Da Nang Thang',
    58: 'Photo Opportunity',
    59: 'Jizzy',
    60: 'Outrider',
    61: 'Ice Cold Killa',
    62: "Toreno's Last Flight",
    63: 'Yay Ka-Boom-Boom',
    64: 'Pier 69',
    65: 'T-Bone Mendez',
    66: 'Mike Toreno',
    67: 'Zeroing In',
    68: 'Test Drive',
    69: 'Customs Fast Track',
    70: 'Puncture Wounds',
    71: 'Back to School',
    72: 'Air Raid',
    73: 'Supply Lines...',
    74: 'New Model Army',
    75: 'Monster',
    76: 'Highjack',
    77: 'Interdiction',
    78: 'Verdant Meadows',
    79: 'N.O.E.',
    80: 'Stowaway',
    81: 'Black Project',
    82: 'Green Goo',
    83: 'Learning to Fly',
    84: 'Fender Ketchup',
    85: 'Explosive Situation',
    86: "You've Had Your Chips",
    87: 'Fish in a Barrel',
    88: 'Don Peyote',
    89: 'Intensive Care',
    90: 'The Meat Business',
    91: 'Freefall',
    92: "Saint Mark's Bistro",
    93: 'Misappropriation',
    94: 'High Noon',
    95: 'Madd Dogg',
    96: 'Architectural Espionage',
    97: 'Key To Her Heart',
    98: 'Dam And Blast',
    99: 'Cop Wheels',
    100: 'Up, Up and Away!',
    101: "Breaking the Bank at Caligula's",
    102: 'A Home In The Hills',
    103: 'Vertical Bird',
    104: 'Home Coming',
    105: 'Cut Throat Business',
    106: 'Beat Down on B Dup',
    107: 'Grove 4 Life',
    108: 'Riot',
    109: 'Los Desperados',
    110: 'End Of The Line (1)',
    111: 'End Of The Line (2)',
    112: 'End Of The Line (3)',
    113: 'Shooting range',
    114: 'Los Santos Gym Fight School',
    115: 'San Fierro Gym Fight School',
    116: 'Las Venturas Gym Fight School',
    117: 'Trucking',
    118: 'Quarry',
    119: 'Boat School',
    120: 'Bike School',
    121: 'Taxi-Driver Sub-Mission',
    122: 'Paramedic Sub-Mission',
    123: 'Firefighter Sub-Mission',
    124: 'Vigilante Sub-Mission',
    125: 'Burglary Sub-Mission',
    126: 'Freight Train Sub-Mission',
    127: 'Pimping Sub-Mission',
    128: 'Arena Mission: Blood Ring',
    129: 'Arena Mission: Kickstart',
    130: 'Beat the Cock!',
    131: 'Courier',
    132: 'The Chiliad Challenge',
    133: 'BMX / NRG-500 STUNT Mission',
    134: 'Buy Properties Mission',
    135: '2player Ram',
    136: '2player bike',
    137: '2player cars',
    138: '2player heli',
    139: '2player peds',
    140: 'Run-around LS',
    141: 'Run-around LV',
    142: 'Run-around SF',
    143: 'Run-around DE',
    144: 'Run-around CO',
    145: 'Run-around (2player)',
    146: 'Run-around (2player)',
    147: 'Run-around (2player)',
    148: 'Run-around (2player)',
    149: 'Run-around (2player)',
    150: 'Run-around (2player)'
};

// Scripts that exist in SA's mission table but are not useful as normal
// multiplayer mission launches.
const blockedMissions = {
    0: "INTRO / INTERNAL",
    1: "INTRO / INTERNAL",
    2: "INTRO / INTERNAL",
    40: "CUTSCENE / SETUP",
    45: "CUTSCENE / SETUP",
    78: "PROPERTY / SETUP",
    87: "CUTSCENE / SETUP",
    134: "PROPERTY / INTERNAL",
    135: "2PLAYER INTERNAL",
    136: "2PLAYER INTERNAL",
    137: "2PLAYER INTERNAL",
    138: "2PLAYER INTERNAL",
    139: "2PLAYER INTERNAL",
    145: "2PLAYER INTERNAL",
    146: "2PLAYER INTERNAL",
    147: "2PLAYER INTERNAL",
    148: "2PLAYER INTERNAL",
    149: "2PLAYER INTERNAL",
    150: "2PLAYER INTERNAL"
};

function missionName(id) {
    return missionNames[id] || ("Mission " + id);
}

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

        if (id >= 400 && id <= 611 && !blockedVehicleModels[id])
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

        if ((id >= 1 && id <= 18) || (id >= 22 && id <= 46))
            return id;

        return -1;
    }

    let name = cleanItemName(raw);
    return weaponNames[name] !== undefined ? weaponNames[name] : -1;
}

function giveBasicWeapons(client) {
    if (!client || !client.player)
        return;

    client.player.giveWeapon(22, 250, true);   // 9mm
    client.player.giveWeapon(25, 100, false);  // Shotgun
    client.player.giveWeapon(29, 500, false);  // MP5
    client.player.giveWeapon(30, 500, false);  // AK-47
}

function giveHeavyWeapons(client) {
    if (!client || !client.player)
        return;

    giveBasicWeapons(client);

    client.player.giveWeapon(31, 500, false);   // M4
    client.player.giveWeapon(34, 80, false);    // Sniper
    client.player.giveWeapon(35, 20, false);    // RPG
    client.player.giveWeapon(38, 1200, false);  // Minigun
}

function playerKey(client) {
    return String(client && client.name ? client.name : "player").toLowerCase();
}

function isValidSkin(id) {
    return VALID_SKINS.indexOf(id) !== -1;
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
    // Grove Street / Johnson house area.
    spawnPlayer(client, [2495.3, -1686.9, 13.5], 0.0, 0);
    fadeCamera(client, true);
}

function changeSkin(client, skinId) {
    if (!client || !client.player)
        return;

    if (!isValidSkin(skinId)) {
        messageClient(
            "Invalid San Andreas skin ID. Use /skins or /randomskin.",
            client,
            COLOUR_RED
        );
        return;
    }

    let p = client.player.position;
    let heading = 0.0;

    try { heading = client.player.heading; } catch (e) {}

    spawnPlayer(client, [p.x, p.y, p.z + 0.2], heading, skinId);
    fadeCamera(client, true);

    let idx = VALID_SKINS.indexOf(skinId);
    if (idx >= 0)
        playerSkinIndex[playerKey(client)] = idx;

    messageClient("Skin changed to ID " + skinId + ".", client, COLOUR_GREEN);
}

function cycleSkin(client) {
    let k = playerKey(client);
    let idx = playerSkinIndex[k];

    if (idx === undefined || idx === null)
        idx = -1;

    idx = (idx + 1) % VALID_SKINS.length;
    playerSkinIndex[k] = idx;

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

function showMissionList(client, page) {
    const total = MAX_MISSION - MIN_MISSION + 1;
    const totalPages = Math.ceil(total / MISSIONS_PER_PAGE);

    page = parseInt(page, 10);
    if (isNaN(page)) page = 1;
    if (page < 1) page = 1;
    if (page > totalPages) page = totalPages;

    const start = MIN_MISSION + ((page - 1) * MISSIONS_PER_PAGE);
    const end = Math.min(start + MISSIONS_PER_PAGE - 1, MAX_MISSION);

    messageClient(
        "=== SA MISSIONS " + start + "-" + end +
        " / page " + page + "/" + totalPages + " ===",
        client,
        COLOUR_YELLOW
    );

    for (let id = start; id <= end; id++) {
        let status = missionStatus(id);
        let prefix = status === "PLAYABLE" ? "" : "[" + status + "] ";
        let colour = status === "PLAYABLE" ? COLOUR_GREEN : COLOUR_YELLOW;

        messageClient(
            id + " - " + prefix + missionName(id),
            client,
            colour
        );
    }

    if (page < totalPages)
        messageClient("Next: /missionlist " + (page + 1), client, COLOUR_YELLOW);
}

function startMissionForAll(client, id, prefix) {
    lastMissionId = id;

    message(
        client.name + " " + prefix + " mission " + id + ": " + missionName(id),
        COLOUR_GREEN
    );

    triggerNetworkEvent("samissions:start", null, id);
}

addEventHandler("OnPlayerJoined", function(event, client) {
    playerSkinIndex[playerKey(client)] = 0;
    respawnPlayer(client);

    messageClient(
        "Welcome to www.siljo-planet.net GTA San Andreas Missions!",
        client,
        COLOUR_GREEN
    );
    messageClient(
        "F1 help | F2 skin | F3 score | F4 vehicles | /gangwar",
        client,
        COLOUR_YELLOW
    );
});

addCommandHandler("help", function(cmd, args, client) {
    triggerNetworkEvent("samissions:showHelp", client);
});

addCommandHandler("respawn", function(cmd, args, client) {
    spCancel(client);
    respawnPlayer(client);
    messageClient("Respawned at Grove Street.", client, COLOUR_GREEN);
});

addCommandHandler("mission", function(cmd, args, client) {
    const id = parseInt(String(args || "").trim(), 10);

    if (isNaN(id)) {
        messageClient(
            "Usage: /mission <0-150>  Example: /mission 11",
            client,
            COLOUR_YELLOW
        );
        return;
    }

    if (id < MIN_MISSION || id > MAX_MISSION) {
        messageClient(
            "San Andreas mission ID must be between 0 and 150.",
            client,
            COLOUR_RED
        );
        return;
    }

    if (isMissionBlocked(id)) {
        messageClient(
            "Mission " + id + " (" + missionName(id) + ") is marked [" +
            missionStatus(id) + "] and is disabled in the co-op launcher.",
            client,
            COLOUR_YELLOW
        );

        if (id >= 0 && id <= 2) {
            messageClient(
                "Use /mission 11 (Big Smoke) as the first normal story mission.",
                client,
                COLOUR_GREEN
            );
        }

        return;
    }

    startMissionForAll(client, id, "started");
});

addCommandHandler("cancelmission", function(cmd, args, client) {
    message(client.name + " cancelled the current mission.", COLOUR_YELLOW);
    triggerNetworkEvent("samissions:cancel", null);
});

addCommandHandler("missionlist", function(cmd, args, client) {
    showMissionList(client, String(args || "").trim());
});

addCommandHandler("missioninfo", function(cmd, args, client) {
    const id = parseInt(String(args || "").trim(), 10);

    if (isNaN(id) || id < MIN_MISSION || id > MAX_MISSION) {
        messageClient("Usage: /missioninfo <0-150>", client, COLOUR_YELLOW);
        return;
    }

    let status = missionStatus(id);

    messageClient(
        "Mission " + id + ": " + missionName(id) + " [" + status + "]",
        client,
        status === "PLAYABLE" ? COLOUR_GREEN : COLOUR_YELLOW
    );
});

addCommandHandler("randommission", function(cmd, args, client) {
    const id = randomPlayableMission();
    startMissionForAll(client, id, "started random");
});

addCommandHandler("restartmission", function(cmd, args, client) {
    if (lastMissionId < MIN_MISSION || isMissionBlocked(lastMissionId)) {
        messageClient(
            "No playable mission has been selected yet.",
            client,
            COLOUR_YELLOW
        );
        return;
    }

    startMissionForAll(client, lastMissionId, "restarted");
});


addCommandHandler("cities", function(cmd, args, client) {
    messageClient("=== SAN ANDREAS CITY TELEPORTS ===", client, COLOUR_YELLOW);
    messageClient("/ls or /losantos - Los Santos / Grove Street", client, COLOUR_GREEN);
    messageClient("/sf or /sanfierro - San Fierro / Doherty", client, COLOUR_GREEN);
    messageClient("/lv or /lasventuras - Las Venturas / The Strip", client, COLOUR_GREEN);
});

addCommandHandler("ls", function(cmd, args, client) {
    teleportTo(client, [2495.3, -1686.9, 13.5], "Los Santos");
});

addCommandHandler("losantos", function(cmd, args, client) {
    teleportTo(client, [2495.3, -1686.9, 13.5], "Los Santos");
});

addCommandHandler("sf", function(cmd, args, client) {
    teleportTo(client, [-2029.0, 157.0, 28.8], "San Fierro");
});

addCommandHandler("sanfierro", function(cmd, args, client) {
    teleportTo(client, [-2029.0, 157.0, 28.8], "San Fierro");
});

addCommandHandler("lv", function(cmd, args, client) {
    teleportTo(client, [2032.0, 1343.0, 10.8], "Las Venturas");
});

addCommandHandler("lasventuras", function(cmd, args, client) {
    teleportTo(client, [2032.0, 1343.0, 10.8], "Las Venturas");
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
    messageClient("=== SAN ANDREAS WEAPONS ===", client, COLOUR_YELLOW);
    messageClient("22 9mm | 23 silenced | 24 deagle | 25 shotgun | 26 sawnoff", client, COLOUR_GREEN);
    messageClient("27 combatshotgun | 28 uzi | 29 mp5 | 30 ak47 | 31 m4 | 32 tec9", client, COLOUR_GREEN);
    messageClient("33 rifle | 34 sniper | 35 rpg | 36 heatseeker", client, COLOUR_GREEN);
    messageClient("37 flamethrower | 38 minigun | 16 grenade | 18 molotov", client, COLOUR_GREEN);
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
    messageClient("=== SAN ANDREAS GARAGE ===", client, COLOUR_YELLOW);
    messageClient("Sports: infernus turismo cheetah banshee bullet supergt comet", client, COLOUR_GREEN);
    messageClient("Tuner: elegy sultan jester uranus flash zr350", client, COLOUR_GREEN);
    messageClient("Bikes: nrg500 pcj600 fcr900 sanchez freeway bf400", client, COLOUR_GREEN);
    messageClient("Air: hydra hunter maverick shamal rustler dodo at400", client, COLOUR_GREEN);
    messageClient("Special: rhino monster patriot swat sandking quad", client, COLOUR_GREEN);
    messageClient("Or use model ID, e.g. /car 522. /randomcar for random.", client, COLOUR_YELLOW);
});

addCommandHandler("skin", function(cmd, args, client) {
    const id = parseInt(String(args || "").trim(), 10);

    if (isNaN(id)) {
        messageClient(
            "Usage: /skin <id>  Example: /skin 105",
            client,
            COLOUR_YELLOW
        );
        return;
    }

    changeSkin(client, id);
});

addCommandHandler("randomskin", function(cmd, args, client) {
    randomSkin(client);
});

addCommandHandler("skins", function(cmd, args, client) {
    messageClient(
        "SA has valid ped skins from 0-312 with several unused gaps.",
        client,
        COLOUR_YELLOW
    );
    messageClient(
        "Examples: 0 CJ | 102-104 Ballas | 105-107 Grove | 108-110 Vagos.",
        client,
        COLOUR_GREEN
    );
    messageClient(
        "265 Tenpenny | 269 Big Smoke | 270 Sweet | 271 Ryder.",
        client,
        COLOUR_GREEN
    );
    messageClient(
        "Use /skin <id>, /randomskin, or press F2.",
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
            "sarace:startRace",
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
    triggerNetworkEvent("sarace:recordStart", client);
});

addCommandHandler("racestop", function(cmd, args, client) {
    triggerNetworkEvent("sarace:recordStop", client);
});

addCommandHandler("raceclear", function(cmd, args, client) {
    triggerNetworkEvent("sarace:recordClear", client);
});

addCommandHandler("racesave", function(cmd, args, client) {
    triggerNetworkEvent("sarace:requestRouteUpload", client, String(args || "").trim());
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
        triggerNetworkEvent("sarace:cancelRace", clients[i]);

    if (typeof funRaceCancelAll === "function")
        funRaceCancelAll(false);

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

addNetworkHandler("sarace:saveRouteUpload", function(client, requestedName, jsonPayload) {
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

addNetworkHandler("sarace:finishRace", function(client, command, gtaRace, elapsed) {
    elapsed = Number(elapsed);
    if (!isFinite(elapsed) || elapsed < 0 || elapsed > 86400) return;

    let cleanCommand = raceCleanToken(command, "race");

    if (
        funRaceDefinitions[cleanCommand] &&
        funRaceHandleFinish(client, cleanCommand, elapsed)
    ) {
        return;
    }

    message(
        client.name + " finished " + (gtaRace ? "GTA Race" : "Race") +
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
const MODE_GANGWAR = "gangwar";

const modeArenas = {
    1: {
        name: "Grove Street",
        spawns: [
            [2495.3,-1686.9,13.5],[2475.0,-1670.0,13.5],
            [2518.0,-1696.0,13.5],[2448.0,-1662.0,13.5]
        ],
        red: [
            [2448.0,-1662.0,13.5],[2460.0,-1670.0,13.5]
        ],
        blue: [
            [2518.0,-1696.0,13.5],[2507.0,-1689.0,13.5]
        ]
    },
    2: {
        name: "San Fierro / Doherty",
        spawns: [
            [-2029.0,157.0,28.8],[-2050.0,143.0,28.8],
            [-2005.0,172.0,28.8],[-1985.0,132.0,28.8]
        ],
        red: [
            [-2050.0,143.0,28.8],[-2040.0,150.0,28.8]
        ],
        blue: [
            [-1985.0,132.0,28.8],[-1995.0,140.0,28.8]
        ]
    },
    3: {
        name: "Las Venturas / The Strip",
        spawns: [
            [2032.0,1343.0,10.8],[2010.0,1328.0,10.8],
            [2055.0,1360.0,10.8],[2070.0,1320.0,10.8]
        ],
        red: [
            [2010.0,1328.0,10.8],[2020.0,1334.0,10.8]
        ],
        blue: [
            [2070.0,1320.0,10.8],[2060.0,1330.0,10.8]
        ]
    }
};


// ============================================================
// LOS SANTOS GANG WAR
// Same physical world; no dimensions.
// ============================================================

const gangWarGangs = {
    grove: {
        name: "Grove Street Families",
        short: "GROVE",
        spawns: [
            [2495.3,-1686.9,13.5],
            [2512.0,-1672.0,13.5],
            [2462.0,-1712.0,13.5]
        ]
    },
    ballas: {
        name: "Ballas",
        short: "BALLAS",
        spawns: [
            [1958.0,-1744.0,13.5],
            [2014.0,-1718.0,13.5],
            [2070.0,-1702.0,13.5]
        ]
    },
    vagos: {
        name: "Los Santos Vagos",
        short: "VAGOS",
        spawns: [
            [2428.0,-1221.0,24.8],
            [2462.0,-1278.0,29.6],
            [2387.0,-1270.0,25.1]
        ]
    }
};

const gangWarTerritories = [
    { id:1, name:"Ganton",          x:2490.0, y:-1685.0, radius:85.0, owner:"grove"  },
    { id:2, name:"Willowfield",     x:2425.0, y:-2010.0, radius:90.0, owner:"grove"  },
    { id:3, name:"Idlewood",        x:1955.0, y:-1745.0, radius:90.0, owner:"ballas" },
    { id:4, name:"Glen Park",       x:2000.0, y:-1115.0, radius:90.0, owner:"ballas" },
    { id:5, name:"East Los Santos", x:2425.0, y:-1250.0, radius:90.0, owner:"vagos"  },
    { id:6, name:"Los Flores",      x:2765.0, y:-1185.0, radius:90.0, owner:"vagos"  }
];

const gangWarCapture = {};
const gangWarKills = { grove:0, ballas:0, vagos:0 };

function gangWarValidGang(value) {
    let gang = String(value || "").toLowerCase();
    return gangWarGangs[gang] ? gang : "";
}

function gangWarGangCount(gang) {
    let count = 0;
    let clients = getClients();

    for (let i = 0; i < clients.length; i++) {
        let c = clients[i];
        let k = modeKey(c);

        if (
            modePlayers[k] === MODE_GANGWAR &&
            modeTeams[k] === gang
        ) {
            count++;
        }
    }

    return count;
}

function gangWarAutoGang() {
    let gangs = ["grove", "ballas", "vagos"];
    let best = gangs[0];
    let bestCount = gangWarGangCount(best);

    for (let i = 1; i < gangs.length; i++) {
        let count = gangWarGangCount(gangs[i]);

        if (count < bestCount) {
            best = gangs[i];
            bestCount = count;
        }
    }

    return best;
}

function gangWarTerritoryCount(gang) {
    let count = 0;

    for (let i = 0; i < gangWarTerritories.length; i++) {
        if (gangWarTerritories[i].owner === gang)
            count++;
    }

    return count;
}

function gangWarDistance2D(x1, y1, x2, y2) {
    let dx = x1 - x2;
    let dy = y1 - y2;
    return Math.sqrt(dx * dx + dy * dy);
}

function gangWarTerritoryAt(client) {
    if (!client || !client.player)
        return null;

    let p = null;

    try {
        p = client.player.position;
    } catch (e) {}

    if (!p)
        return null;

    for (let i = 0; i < gangWarTerritories.length; i++) {
        let t = gangWarTerritories[i];

        if (gangWarDistance2D(p.x, p.y, t.x, t.y) <= t.radius)
            return t;
    }

    return null;
}

function gangWarBuildStatus(client) {
    let t = gangWarTerritoryAt(client);

    let summary =
        "Territories  GROVE " + gangWarTerritoryCount("grove") +
        " | BALLAS " + gangWarTerritoryCount("ballas") +
        " | VAGOS " + gangWarTerritoryCount("vagos");

    if (!t)
        return summary + "  |  Enter a territory to capture it.";

    let progress = gangWarCapture[t.id];
    let captureText = "";

    if (progress && progress.value > 0 && gangWarGangs[progress.gang]) {
        captureText =
            " | Capture: " +
            gangWarGangs[progress.gang].short +
            " " + progress.value + "%";
    }

    return (
        t.name +
        " | Owner: " + gangWarGangs[t.owner].short +
        captureText +
        "  |  " + summary
    );
}

function gangWarSendStatus() {
    let clients = getClients();

    for (let i = 0; i < clients.length; i++) {
        let c = clients[i];
        let k = modeKey(c);

        if (modePlayers[k] !== MODE_GANGWAR)
            continue;

        try {
            triggerNetworkEvent(
                "sagang:status",
                c,
                gangWarBuildStatus(c)
            );
        } catch (e) {}
    }
}

function gangWarTick() {
    try {
        let clients = getClients();

        for (let ti = 0; ti < gangWarTerritories.length; ti++) {
            let t = gangWarTerritories[ti];
            let counts = { grove:0, ballas:0, vagos:0 };

            for (let ci = 0; ci < clients.length; ci++) {
                let c = clients[ci];
                let k = modeKey(c);

                if (modePlayers[k] !== MODE_GANGWAR)
                    continue;

                let gang = modeTeams[k] || "";

                if (!gangWarGangs[gang] || !c.player)
                    continue;

                try {
                    let p = c.player.position;

                    if (
                        gangWarDistance2D(p.x, p.y, t.x, t.y) <= t.radius
                    ) {
                        counts[gang]++;
                    }
                } catch (e) {}
            }

            let present = [];

            if (counts.grove > 0) present.push("grove");
            if (counts.ballas > 0) present.push("ballas");
            if (counts.vagos > 0) present.push("vagos");

            let progress = gangWarCapture[t.id];

            if (!progress) {
                progress = { gang:"", value:0 };
                gangWarCapture[t.id] = progress;
            }

            if (present.length === 1) {
                let attacker = present[0];

                if (attacker === t.owner) {
                    progress.gang = "";
                    progress.value = 0;
                } else {
                    if (progress.gang !== attacker) {
                        progress.gang = attacker;
                        progress.value = 0;
                    }

                    progress.value += 5;

                    if (progress.value >= 100) {
                        let oldOwner = t.owner;

                        t.owner = attacker;
                        progress.gang = "";
                        progress.value = 0;

                        message(
                            gangWarGangs[attacker].name +
                            " captured " + t.name +
                            " from " +
                            gangWarGangs[oldOwner].name + "!",
                            COLOUR_GREEN
                        );
                    }
                }
            }
            else if (progress.value > 0) {
                progress.value -= 2;

                if (progress.value <= 0) {
                    progress.value = 0;
                    progress.gang = "";
                }
            }
        }

        gangWarSendStatus();
    } catch (e) {}

    setTimeout(gangWarTick, 1000);
}

setTimeout(gangWarTick, 1500);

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
    if (mode === MODE_GANGWAR) return "Gang War";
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
            triggerNetworkEvent("samode:setLoadout", client, mode, level);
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
    let arenaName = arena.name;
    let spawn = null;

    if (mode === MODE_GANGWAR) {
        let gang = gangWarValidGang(modeTeams[k]) || gangWarAutoGang();

        modeTeams[k] = gang;
        spawn = modePick(gangWarGangs[gang].spawns);
        arenaName = "Los Santos Gang Territories";
    }
    else if (mode === MODE_TDM) {
        let team = modeTeams[k] || modeAutoTeam();

        modeTeams[k] = team;
        spawn = modePick(team === "red" ? arena.red : arena.blue);
    }
    else {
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

        if (mode === MODE_GUNGAME)
            client.player.armour = 0.0;
        else if (mode === MODE_TDM)
            client.player.armour = 50.0;
        else
            client.player.armour = 35.0;
    } catch (e) {}

    modeSendLoadout(client);

    triggerNetworkEvent(
        "samode:modeChanged",
        client,
        mode,
        arenaName,
        modeTeams[k] || ""
    );

    if (mode === MODE_GANGWAR)
        gangWarSendStatus();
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
    }
    else if (mode === MODE_GANGWAR) {
        modeTeams[k] =
            gangWarValidGang(team) || gangWarAutoGang();
    }
    else {
        delete modeTeams[k];
    }

    if (mode === MODE_GUNGAME)
        modeGunLevel[k] = 0;
    else
        delete modeGunLevel[k];

    modeSpawn(client);

    if (mode === MODE_GANGWAR) {
        messageClient(
            "Joined Gang War | " +
            gangWarGangs[modeTeams[k]].name +
            " | capture Los Santos territories.",
            client,
            COLOUR_GREEN
        );
    } else {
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

    triggerNetworkEvent("samode:modeChanged", client, MODE_FREE, "", "");
    triggerNetworkEvent("sagang:status", client, "");
    triggerNetworkEvent("samode:setLoadout", client, MODE_FREE, 0);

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
        "  -  " + modeTdmBlueScore + " BLUE\n";

    text +=
        "GANG WAR  GROVE K:" + gangWarKills.grove +
        " T:" + gangWarTerritoryCount("grove") +
        " | BALLAS K:" + gangWarKills.ballas +
        " T:" + gangWarTerritoryCount("ballas") +
        " | VAGOS K:" + gangWarKills.vagos +
        " T:" + gangWarTerritoryCount("vagos") +
        "\n\n";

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

        if (mode === MODE_GANGWAR)
            suffix = " " +
                gangWarGangs[modeTeams[k] || "grove"].short;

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
        "samode:showScore",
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
            if (victimMode === MODE_GANGWAR) {
                let killerGang = modeTeams[kk] || "";
                let victimGang = modeTeams[vk] || "";

                if (killerGang && killerGang === victimGang) {
                    if (gangWarKills[killerGang] > 0)
                        gangWarKills[killerGang]--;

                    message(
                        "GANG TEAMKILL: " +
                        killer.name + " killed " + victim.name,
                        COLOUR_RED
                    );
                }
                else if (
                    gangWarGangs[killerGang] &&
                    gangWarGangs[victimGang]
                ) {
                    modeEnsureStats(killer).kills++;
                    gangWarKills[killerGang]++;

                    message(
                        killer.name + " [" +
                        gangWarGangs[killerGang].short +
                        "] killed " + victim.name + " [" +
                        gangWarGangs[victimGang].short + "]",
                        COLOUR_YELLOW
                    );
                }
            }
            else if (victimMode === MODE_TDM) {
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
    messageClient("/gangwar [grove|ballas|vagos] - LS territory war", client, COLOUR_GREEN);
    messageClient("/gangs /territories - Gang War status", client, COLOUR_GREEN);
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


addCommandHandler("gangwar", function(cmd, args, client) {
    let requested = String(args || "").trim().toLowerCase();
    let gang = requested ? gangWarValidGang(requested) : gangWarAutoGang();

    if (!gang) {
        messageClient(
            "Usage: /gangwar [grove|ballas|vagos]",
            client,
            COLOUR_YELLOW
        );
        return;
    }

    modeJoin(client, MODE_GANGWAR, 1, gang);
});

addCommandHandler("gw", function(cmd, args, client) {
    let requested = String(args || "").trim().toLowerCase();
    let gang = requested ? gangWarValidGang(requested) : gangWarAutoGang();

    if (!gang) {
        messageClient(
            "Usage: /gw [grove|ballas|vagos]",
            client,
            COLOUR_YELLOW
        );
        return;
    }

    modeJoin(client, MODE_GANGWAR, 1, gang);
});

addCommandHandler("gangs", function(cmd, args, client) {
    messageClient("=== LOS SANTOS GANG WAR ===", client, COLOUR_YELLOW);

    let gangs = ["grove", "ballas", "vagos"];

    for (let i = 0; i < gangs.length; i++) {
        let gang = gangs[i];

        messageClient(
            gangWarGangs[gang].name +
            " | players " + gangWarGangCount(gang) +
            " | kills " + gangWarKills[gang] +
            " | territories " + gangWarTerritoryCount(gang),
            client,
            COLOUR_GREEN
        );
    }
});

addCommandHandler("territories", function(cmd, args, client) {
    messageClient("=== GANG WAR TERRITORIES ===", client, COLOUR_YELLOW);

    for (let i = 0; i < gangWarTerritories.length; i++) {
        let t = gangWarTerritories[i];
        let progress = gangWarCapture[t.id];
        let extra = "";

        if (
            progress &&
            progress.value > 0 &&
            gangWarGangs[progress.gang]
        ) {
            extra =
                " | " +
                gangWarGangs[progress.gang].short +
                " capturing " + progress.value + "%";
        }

        messageClient(
            t.id + " - " + t.name +
            " | owner " + gangWarGangs[t.owner].short +
            extra,
            client,
            COLOUR_GREEN
        );
    }
});

addCommandHandler("leavegangwar", function(cmd, args, client) {
    modeLeave(client);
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

    if (mode === MODE_GANGWAR) {
        let gang = modeTeams[k] || "grove";

        extra =
            " | " + gangWarGangs[gang].name +
            " | territories " + gangWarTerritoryCount(gang);
    }

    messageClient(
        client.name + " | " + modeName(mode) + extra +
        " | K:" + st.kills + " D:" + st.deaths,
        client,
        COLOUR_GREEN
    );
});

addNetworkHandler("samode:requestScore", function(client) {
    modeShowScore(client);
});


// ============================================================
// F4 VEHICLE SPAWNER
// ============================================================

const vspAllowedModels = [402,411,415,429,434,451,477,480,494,496,502,503,504,506,533,541,555,587,589,602,603,550,558,559,560,561,562,565,412,474,475,518,534,535,536,542,545,549,566,567,575,576,400,401,404,405,409,410,419,421,422,426,436,439,445,458,466,467,478,479,491,492,507,516,517,526,527,529,540,543,546,547,551,554,580,585,600,604,605,424,444,470,489,505,495,500,556,557,568,579,448,461,462,463,468,521,522,523,581,586,471,481,509,510,403,406,408,413,414,418,433,440,443,455,456,459,482,483,498,499,508,514,515,524,525,528,552,578,582,588,609,485,486,530,531,532,539,572,573,574,583,407,416,427,428,432,490,497,544,596,597,598,599,601,420,423,431,437,438,457,571,430,446,452,453,454,472,473,484,493,595,417,425,447,460,469,476,487,488,511,512,513,519,520,548,553,563,577,592,593];
const vspLastSpawn = {};

addCommandHandler("vspawn", function(cmd, args, client) {
    triggerNetworkEvent("savsp:toggle", client);
});

addNetworkHandler("savsp:spawn", function(client, model) {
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

        messageClient(
            "Spawned vehicle model " + model + ".",
            client,
            COLOUR_GREEN
        );
    } catch (e) {
        messageClient("Vehicle spawn failed: " + e, client, COLOUR_RED);
    }
});


// ============================================================
// SILJO FUN RACES: utility vehicle race set
// One vehicle per eligible Free Roam player.
// Same physical world; no dimensions.
// ============================================================

const FUNRACE_TRACTOR_MODEL = 531;
const FUNRACE_FORKLIFT_MODEL = 530;
const FUNRACE_HARVESTER_MODEL = 532;
const FUNRACE_MOWER_MODEL = 572;
const FUNRACE_SWEEPER_MODEL = 574;
const FUNRACE_BAGGAGE_MODEL = 485;

// Default routes come directly from race_routes.json:
//   racesiljo          = tractor route
//   racesiljo_forklift = forklift route
// Harvester + Mower share the tractor route.
// Sweeper + Baggage share the forklift route.
const funRaceDefinitions = {
    tractor: {
        label: "TRACTOR CHAOS",
        model: FUNRACE_TRACTOR_MODEL,
        heading: 90.0,
        defaultRouteCommand: "racesiljo"
    },

    harvester: {
        label: "HARVESTER CHAOS",
        model: FUNRACE_HARVESTER_MODEL,
        heading: 90.0,
        defaultRouteCommand: "racesiljo"
    },

    mower: {
        label: "MOWER CHAOS",
        model: FUNRACE_MOWER_MODEL,
        heading: 90.0,
        defaultRouteCommand: "racesiljo"
    },

    forklift: {
        label: "FORKLIFT GRAND PRIX",
        model: FUNRACE_FORKLIFT_MODEL,
        heading: 90.0,
        defaultRouteCommand: "racesiljo_forklift"
    },

    sweeper: {
        label: "SWEEPER GRAND PRIX",
        model: FUNRACE_SWEEPER_MODEL,
        heading: 90.0,
        defaultRouteCommand: "racesiljo_forklift"
    },

    baggage: {
        label: "BAGGAGE GRAND PRIX",
        model: FUNRACE_BAGGAGE_MODEL,
        heading: 90.0,
        defaultRouteCommand: "racesiljo_forklift"
    }
};

let funRaceBusy = false;
let funRaceKind = "";
let funRaceVehicles = [];
let funRaceParticipants = {};
let funRaceFinishOrder = 0;
let funRaceGeneration = 0;

function funRaceClientKey(client) {
    return modeKey(client);
}

function funRaceEligibleClients() {
    let result = [];
    let clients = getClients();

    for (let i = 0; i < clients.length; i++) {
        let c = clients[i];

        if (!c || !c.player)
            continue;

        let k = modeKey(c);
        let mode = modePlayers[k] || MODE_FREE;

        if (mode !== MODE_FREE)
            continue;

        result.push(c);
    }

    return result;
}

function funRaceDestroyVehicles() {
    for (let i = 0; i < funRaceVehicles.length; i++) {
        try {
            if (funRaceVehicles[i])
                destroyElement(funRaceVehicles[i]);
        } catch (e) {}
    }

    funRaceVehicles = [];
}

function funRaceReset(cleanVehicles) {
    funRaceBusy = false;
    funRaceKind = "";
    funRaceParticipants = {};
    funRaceFinishOrder = 0;

    if (cleanVehicles)
        funRaceDestroyVehicles();
}

function funRaceGridPosition(start, index) {
    // 4-wide grid; enough spacing even for tractors.
    let lane = index % 4;
    let row = Math.floor(index / 4);

    return new Vec3(
        Number(start[0]) - row * 6.0,
        Number(start[1]) + (lane - 1.5) * 4.5,
        Number(start[2]) + 0.25
    );
}

function funRaceTryWarp(client, vehicle) {
    if (!client || !client.player || !vehicle)
        return;

    try {
        client.player.warpIntoVehicle(vehicle.id, 0);
    } catch (e) {}
}

function funRacePreparePlayer(client, vehicle, pos, label, heading) {
    try {
        triggerNetworkEvent("samissions:cancel", client);
        triggerNetworkEvent("sarace:cancelRace", client);
    } catch (e) {}

    try {
        client.player.position = new Vec3(pos.x, pos.y, pos.z + 1.0);
        client.player.heading = Number(heading || 90.0);
        client.player.health = 100.0;
    } catch (e) {}

    try {
        vehicle.heading = Number(heading || 90.0);
        vehicle.engine = false;
        vehicle.velocity = new Vec3(0.0, 0.0, 0.0);
    } catch (e) {}

    // SA normally accepts the documented vehicle.id form.
    setTimeout(function() {
        funRaceTryWarp(client, vehicle);
    }, 250);

    setTimeout(function() {
        funRaceTryWarp(client, vehicle);
    }, 900);

    messageClient(
        label + ": your vehicle is ready. Race starts in 8 seconds!",
        client,
        COLOUR_YELLOW
    );
    messageClient(
        "If auto-enter misses, press F and get into the vehicle before GO.",
        client,
        COLOUR_YELLOW
    );
}

function funRaceCountdownMessage(clients, text) {
    for (let i = 0; i < clients.length; i++) {
        let c = clients[i];

        if (!c)
            continue;

        messageClient(text, c, COLOUR_YELLOW);
    }
}


function funRaceFindSavedRoute(starter, rawName) {
    let raw = String(rawName || "").trim();

    if (!raw)
        return null;

    let command = raceFindCommand(raw);

    // Convenience: /tractor mytrack should also find your own saved
    // route even though the full command is race<username>_mytrack.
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

function funRaceStart(kind, starter, requestedRoute) {
    kind = String(kind || "").toLowerCase();

    let def = funRaceDefinitions[kind];

    if (!def || !starter)
        return;

    if (funRaceBusy) {
        messageClient(
            "A fun race is already running. Use /racecancel if it is stuck.",
            starter,
            COLOUR_RED
        );
        return;
    }

    let defaultRoute = savedRaceRoutes[def.defaultRouteCommand];

    if (!defaultRoute || !defaultRoute.points || defaultRoute.points.length < 2) {
        messageClient(
            def.label + ": default route /" + def.defaultRouteCommand +
            " is missing from race_routes.json.",
            starter,
            COLOUR_RED
        );
        return;
    }

    let routePoints = defaultRoute.points;
    let raceLabel = def.label;
    let rawRoute = String(requestedRoute || "").trim();

    if (rawRoute) {
        let saved = funRaceFindSavedRoute(starter, rawRoute);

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
            def.label + " / " +
            (saved.name ? saved.name : saved.command);

        messageClient(
            "Using recorded route: /" + saved.command,
            starter,
            COLOUR_GREEN
        );
    }

    let clients = funRaceEligibleClients();

    if (clients.length < 1) {
        messageClient(
            "No Free Roam players are available for this race.",
            starter,
            COLOUR_RED
        );
        return;
    }

    funRaceDestroyVehicles();

    funRaceBusy = true;
    funRaceKind = kind;
    funRaceParticipants = {};
    funRaceFinishOrder = 0;
    funRaceGeneration++;

    let generation = funRaceGeneration;
    let startPoint = routePoints[0];

    message(
        starter.name + " started " + raceLabel +
        " for " + clients.length + " player(s)!",
        COLOUR_YELLOW
    );

    for (let i = 0; i < clients.length; i++) {
        let c = clients[i];
        let pos = funRaceGridPosition(startPoint, i);
        let vehicle = null;

        try {
            vehicle = gta.createVehicle(
                def.model,
                new Vec3(pos.x, pos.y, pos.z)
            );
        } catch (e) {
            messageClient(
                raceLabel + " vehicle spawn failed: " + e,
                c,
                COLOUR_RED
            );
            continue;
        }

        funRaceVehicles.push(vehicle);
        funRaceParticipants[funRaceClientKey(c)] = {
            name: String(c.name || "player"),
            finished: false
        };

        funRacePreparePlayer(c, vehicle, pos, raceLabel, def.heading);
    }

    setTimeout(function() {
        if (!funRaceBusy || generation !== funRaceGeneration)
            return;

        funRaceCountdownMessage(clients, "3...");
    }, 5000);

    setTimeout(function() {
        if (!funRaceBusy || generation !== funRaceGeneration)
            return;

        funRaceCountdownMessage(clients, "2...");
    }, 6000);

    setTimeout(function() {
        if (!funRaceBusy || generation !== funRaceGeneration)
            return;

        funRaceCountdownMessage(clients, "1...");
    }, 7000);

    setTimeout(function() {
        if (!funRaceBusy || generation !== funRaceGeneration)
            return;

        let payload = JSON.stringify(routePoints);

        for (let i = 0; i < funRaceVehicles.length; i++) {
            try {
                funRaceVehicles[i].engine = true;
            } catch (e) {}
        }

        for (let i = 0; i < clients.length; i++) {
            let c = clients[i];

            if (!c || !c.player)
                continue;

            let participant =
                funRaceParticipants[funRaceClientKey(c)];

            if (!participant)
                continue;

            triggerNetworkEvent(
                "sarace:startRace",
                c,
                kind,
                raceLabel,
                payload,
                false
            );

            messageClient(
                "GO GO GO! " + raceLabel,
                c,
                COLOUR_GREEN
            );
        }
    }, 8000);

    setTimeout(function() {
        if (!funRaceBusy || generation !== funRaceGeneration)
            return;

        message(
            raceLabel +
            " timed out. Vehicles will be cleaned up.",
            COLOUR_YELLOW
        );

        funRaceReset(true);
    }, 360000);
}

function funRaceOrdinal(n) {
    n = Number(n);

    if (n === 1) return "1st";
    if (n === 2) return "2nd";
    if (n === 3) return "3rd";

    return n + "th";
}

function funRaceHandleFinish(client, command, elapsed) {
    let kind = String(command || "").toLowerCase();

    if (
        !funRaceBusy ||
        kind !== funRaceKind ||
        !funRaceDefinitions[kind]
    ) {
        return false;
    }

    let k = funRaceClientKey(client);
    let participant = funRaceParticipants[k];

    if (!participant || participant.finished)
        return true;

    participant.finished = true;
    funRaceFinishOrder++;

    message(
        funRaceOrdinal(funRaceFinishOrder) + " - " +
        client.name + " finished " +
        funRaceDefinitions[kind].label +
        " in " + Number(elapsed).toFixed(2) + "s!",
        COLOUR_GREEN
    );

    let total = 0;
    let finished = 0;

    for (let keyName in funRaceParticipants) {
        total++;

        if (funRaceParticipants[keyName].finished)
            finished++;
    }

    if (total > 0 && finished >= total) {
        let generation = funRaceGeneration;

        message(
            funRaceDefinitions[kind].label +
            " finished! Cleaning vehicles in 15 seconds.",
            COLOUR_YELLOW
        );

        funRaceBusy = false;

        setTimeout(function() {
            if (generation !== funRaceGeneration)
                return;

            funRaceDestroyVehicles();
            funRaceKind = "";
            funRaceParticipants = {};
            funRaceFinishOrder = 0;
        }, 15000);
    }

    return true;
}

function funRaceCancelAll(showMessage) {
    if (!funRaceBusy && funRaceVehicles.length === 0)
        return;

    funRaceGeneration++;
    funRaceReset(true);

    if (showMessage)
        message("Fun race cancelled and vehicles removed.", COLOUR_YELLOW);
}

addCommandHandler("tractor", function(cmd, args, client) {
    funRaceStart("tractor", client, args);
});

addCommandHandler("forklift", function(cmd, args, client) {
    funRaceStart("forklift", client, args);
});

addCommandHandler("harvester", function(cmd, args, client) {
    funRaceStart("harvester", client, args);
});

addCommandHandler("mower", function(cmd, args, client) {
    funRaceStart("mower", client, args);
});

addCommandHandler("sweeper", function(cmd, args, client) {
    funRaceStart("sweeper", client, args);
});

addCommandHandler("baggage", function(cmd, args, client) {
    funRaceStart("baggage", client, args);
});

addCommandHandler("funracecancel", function(cmd, args, client) {
    funRaceCancelAll(true);

    let clients = getClients();

    for (let i = 0; i < clients.length; i++)
        triggerNetworkEvent("sarace:cancelRace", clients[i]);
});


