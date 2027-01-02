"use strict";

// www.siljo-planet.net - GTA San Andreas Missions v1

let helpVisible = false;
let helpOpenedAt = 0;
let lastF1Tick = 0;

let uiFontTitle = null;
let uiFont = null;
let uiFontSmall = null;

function makeHelpFonts() {
    try {
        uiFontTitle = lucasFont.createDefaultFont(28.0, "Arial", "Bold");
        uiFont = lucasFont.createDefaultFont(20.0, "Arial", "Regular");
        uiFontSmall = lucasFont.createDefaultFont(16.0, "Arial", "Regular");
        return true;
    } catch (e) {
        message("Font init error: " + e, COLOUR_RED);
        return false;
    }
}

bindEventHandler("OnResourceStart", thisResource, function(event, resource) {
    makeHelpFonts();
});

bindEventHandler("OnResourceReady", thisResource, function(event, resource) {
    if (!uiFont)
        makeHelpFonts();
});

function renderCentered(font, text, y, colour) {
    if (!font)
        return;

    font.render(
        String(text),
        new Vec2(0, y),
        gta.width,
        0.5,
        0.0,
        font.size,
        colour,
        false,
        true,
        false,
        true
    );
}

function showHelpPanel() {
    helpVisible = true;
    helpOpenedAt = sdl.ticks;
}

function toggleHelpPanel() {
    helpVisible = !helpVisible;

    if (helpVisible)
        helpOpenedAt = sdl.ticks;
}

addNetworkHandler("samissions:showHelp", function() {
    showHelpPanel();
});

addNetworkHandler("samissions:start", function(missionId) {
    try {
        if (gta.onMission)
            gta.cancelMission();
    } catch (e) {}

    setTimeout(function() {
        try {
            gta.startMission(missionId);
            message(
                "Starting San Andreas mission " + missionId + "...",
                COLOUR_GREEN
            );
        } catch (e) {
            message("Mission start failed: " + e, COLOUR_RED);
        }
    }, 300);
});

addNetworkHandler("samissions:cancel", function() {
    try {
        if (gta.onMission) {
            gta.cancelMission();
            message("Mission cancelled.", COLOUR_YELLOW);
        } else {
            message("No mission is currently running.", COLOUR_YELLOW);
        }
    } catch (e) {
        message("Mission cancel failed: " + e, COLOUR_RED);
    }
});

// Same F1 method that proved reliable on the Vice City missions server.
addEventHandler("OnKeyDown", function(event, virtualKey, physicalKey, keyModifiers) {
    if (virtualKey !== SDLK_F1)
        return;

    let now = sdl.ticks;

    if ((now - lastF1Tick) < 350)
        return;

    lastF1Tick = now;
    toggleHelpPanel();
});

function drawHelpPanel() {
    if (!helpVisible)
        return;

    if ((sdl.ticks - helpOpenedAt) > 30000) {
        helpVisible = false;
        return;
    }

    if (!uiFont || !uiFontTitle || !uiFontSmall) {
        if (!makeHelpFonts()) {
            helpVisible = false;
            return;
        }
    }

    try {
        let startY = Math.max(60, gta.height * 0.10);

        renderCentered(
            uiFontTitle,
            "www.siljo-planet.net - GTA SAN ANDREAS MISSIONS",
            startY,
            COLOUR_YELLOW
        );

        let lines = [
            "/mission <0-150> - start playable mission",
            "/cancelmission - cancel current mission",
            "/missionlist [page] - list missions + status",
            "/missioninfo <id> - mission information",
            "/randommission - random playable mission",
            "/restartmission - restart last mission",
            "/skin <id> - change character skin",
            "/randomskin - random character skin",
            "/skins - skin ID help",
            "/weapons /heavy - weapon loadouts",
            "/weapon <name|id> [ammo] /weaponlist",
            "F4 - vehicle spawner menu (/vspawn)",
            "/car <name|id> /randomcar /garage",
            "/cities - city teleport list",
            "/ls /sf /lv - Los Santos / San Fierro / Las Venturas",
            "/racerecord /racestop /racesave [name]",
            "/races /myraces /raceplay <race>",
            "/gtarace <race> /gtaraces /racecancel",
            "/tractor /harvester /mower - tractor route from race_routes.json",
            "/forklift /sweeper /baggage - forklift route from race_routes.json",
            "/modes /arenas - PvP modes and arenas",
            "/dm [1-3] /tdm [red|blue] [1-3]",
            "/gungame [1-3] /gangwar [grove|ballas|vagos]",
            "/gangs /territories /leavegangwar",
            "/leavemode /score (F3)",
            "/leavedm /leavetdm /leavegungame",
            "/respawn - respawn at Grove Street"
        ];

        let y = startY + 45;

        for (let i = 0; i < lines.length; i++) {
            renderCentered(uiFont, lines[i], y, COLOUR_WHITE);
            y += 28;
        }

        renderCentered(
            uiFontSmall,
            "F1 - close help     F2 - next skin",
            y + 12,
            COLOUR_YELLOW
        );
    } catch (e) {
        helpVisible = false;
        message("Help HUD error: " + e, COLOUR_RED);
    }
}

addEventHandler("OnDrawnHUD", function(event) {
    drawHelpPanel();
});


// ============================================================
// Persistent Race / GTA Race
// ============================================================
let routeRecording = false;
let recordedRoute = [];
let recordLastPoint = null;

let serverRaceActive = false;
let serverRaceGTA = false;
let serverRaceCommand = "";
let serverRaceLabel = "";
let serverRacePoints = [];
let serverRaceIndex = 0;
let serverRaceStartedAt = 0;
let serverRaceBlip = null;
let serverRaceCheckpointBlips = [];
let serverRaceGroundMarker = null;

// Model 1559 is GTA SA's Interior enter/exit marker visual.
// Using it as a non-collectable pickup gives us the big yellow
// entrance-style ground marker without the unavailable sphere-marker API.
const RACE_GROUND_MARKER_MODEL = 1559;
const RACE_GROUND_MARKER_PICKUP_TYPE = 1;
const RACE_MAP_BLIP_LIMIT = 50;


function raceDistance(a, b) {
    let dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function raceCurrentPosition() {
    try {
        if (localClient.player && localClient.player.vehicle) {
            let p = localClient.player.vehicle.position;
            return new Vec3(p.x, p.y, p.z);
        }

        if (localClient.player) {
            let p = localClient.player.position;
            return new Vec3(p.x, p.y, p.z);
        }
    } catch (e) {}

    return null;
}

function raceDirectionText(from, to) {
    let dx = to.x - from.x;
    let dy = to.y - from.y;
    let a = Math.atan2(dy, dx) * 180.0 / Math.PI;
    if (a < 0) a += 360.0;

    if (a < 22.5 || a >= 337.5) return "E";
    if (a < 67.5) return "NE";
    if (a < 112.5) return "N";
    if (a < 157.5) return "NW";
    if (a < 202.5) return "W";
    if (a < 247.5) return "SW";
    if (a < 292.5) return "S";
    return "SE";
}

function raceAddRecordedPoint(force) {
    if (!routeRecording) return;

    let p = raceCurrentPosition();
    if (!p) return;

    if (!recordLastPoint || force || raceDistance(p, recordLastPoint) >= 100.0) {
        recordedRoute.push(new Vec3(p.x, p.y, p.z));
        recordLastPoint = new Vec3(p.x, p.y, p.z);
        message("Race point " + recordedRoute.length + " recorded.", COLOUR_GREEN);
    }
}

function raceRemoveBlip() {
    if (!serverRaceBlip) return;
    try { destroyElement(serverRaceBlip); } catch (e) {}
    serverRaceBlip = null;
}

function raceSetBlip(point) {
    raceRemoveBlip();

    if (!point)
        return;

    try {
        // SA radar icon 41 = MAP WAYPOINT.
        // Icon 0 is RADAR_SPRITE_NONE and is intentionally invisible.
        serverRaceBlip = gta.createBlip(
            new Vec3(point.x, point.y, point.z),
            41,
            3,
            0
        );
    } catch (e) {
        serverRaceBlip = null;
        message("Checkpoint map blip error: " + e, COLOUR_RED);
    }
}


function raceDestroyElementSafe(element) {
    if (!element)
        return;

    try {
        destroyElement(element);
    } catch (e) {}
}

function raceClearCheckpointVisuals() {
    for (let i = 0; i < serverRaceCheckpointBlips.length; i++)
        raceDestroyElementSafe(serverRaceCheckpointBlips[i]);

    serverRaceCheckpointBlips = [];
}

function raceBuildCheckpointVisuals() {
    raceClearCheckpointVisuals();

    if (
        !serverRaceActive ||
        !serverRacePoints ||
        serverRaceIndex <= 0 ||
        serverRaceIndex >= serverRacePoints.length
    ) {
        return;
    }

    // Current checkpoint is icon 41 (map waypoint).
    // Upcoming checkpoints are icon 53 (race).
    let mapEnd = Math.min(
        serverRacePoints.length,
        serverRaceIndex + RACE_MAP_BLIP_LIMIT
    );

    for (let i = serverRaceIndex + 1; i < mapEnd; i++) {
        let p = serverRacePoints[i];

        try {
            let blip = gta.createBlip(
                new Vec3(p.x, p.y, p.z),
                53,
                1,
                0
            );

            if (blip)
                serverRaceCheckpointBlips.push(blip);
        } catch (e) {}
    }
}

function raceRemoveGroundMarker() {
    if (!serverRaceGroundMarker)
        return;

    try {
        destroyElement(serverRaceGroundMarker);
    } catch (e) {}

    serverRaceGroundMarker = null;
}

function raceSetGroundMarker(point) {
    raceRemoveGroundMarker();

    if (!point)
        return;

    try {
        serverRaceGroundMarker = gta.createPickup(
            RACE_GROUND_MARKER_MODEL,
            new Vec3(point.x, point.y, point.z + 0.35),
            RACE_GROUND_MARKER_PICKUP_TYPE
        );

        if (serverRaceGroundMarker) {
            try { addToWorld(serverRaceGroundMarker); } catch (e) {}
            try { serverRaceGroundMarker.streamInDistance = 350.0; } catch (e) {}
            try { serverRaceGroundMarker.streamOutDistance = 425.0; } catch (e) {}
        }
    } catch (e) {
        serverRaceGroundMarker = null;
        message("Checkpoint ground marker error: " + e, COLOUR_RED);
    }
}

function raceCancelLocal(showText) {
    serverRaceActive = false;
    serverRacePoints = [];
    serverRaceIndex = 0;
    raceRemoveBlip();
    raceClearCheckpointVisuals();
    raceRemoveGroundMarker();

    if (showText)
        message("Race cancelled.", COLOUR_YELLOW);
}

function raceStartPlayback(command, label, rawPoints, gtaRace) {
    if (!Array.isArray(rawPoints) || rawPoints.length < 2) {
        message("Saved race has too few points.", COLOUR_RED);
        return;
    }

    let points = [];
    for (let i = 0; i < rawPoints.length; i++) {
        let p = rawPoints[i];
        if (!Array.isArray(p) || p.length < 3) continue;
        points.push(new Vec3(Number(p[0]), Number(p[1]), Number(p[2])));
    }

    if (points.length < 2) {
        message("Saved race contains invalid points.", COLOUR_RED);
        return;
    }

    routeRecording = false;
    serverRaceActive = true;
    serverRaceGTA = gtaRace === true;
    serverRaceCommand = String(command || "race");
    serverRaceLabel = String(label || command || "Race");
    serverRacePoints = points;
    serverRaceIndex = 1;
    serverRaceStartedAt = sdl.ticks;

    raceBuildCheckpointVisuals();
    raceSetBlip(points[1]);
    raceSetGroundMarker(points[1]);

    if (!serverRaceGTA) {
        try {
            if (localClient.player)
                localClient.player.clearWeapons();
        } catch (e) {}
    }

    message(
        (serverRaceGTA ? "GTA RACE" : "RACE") +
        " started: " + serverRaceLabel +
        " (" + (points.length - 1) + " checkpoints)",
        COLOUR_GREEN
    );

    message(
        "Checkpoint label is visible in-world; route is visible on radar/map.",
        COLOUR_YELLOW
    );
}

addNetworkHandler("sarace:recordStart", function() {
    raceCancelLocal(false);
    recordedRoute = [];
    routeRecording = true;
    recordLastPoint = null;
    raceAddRecordedPoint(true);
    message(
        "Race recording started. A point is saved about every 100m.",
        COLOUR_YELLOW
    );
});

addNetworkHandler("sarace:recordStop", function() {
    if (!routeRecording) {
        message("Race recording is not active.", COLOUR_YELLOW);
        return;
    }

    raceAddRecordedPoint(true);
    routeRecording = false;
    message(
        "Route recorded: " + recordedRoute.length +
        " points. Use /racesave [name].",
        COLOUR_GREEN
    );
});

addNetworkHandler("sarace:recordClear", function() {
    routeRecording = false;
    recordedRoute = [];
    recordLastPoint = null;
    message("Local race recording cleared.", COLOUR_GREEN);
});

addNetworkHandler("sarace:requestRouteUpload", function(requestedName) {
    if (routeRecording) {
        message("Use /racestop before /racesave.", COLOUR_YELLOW);
        return;
    }

    if (!recordedRoute || recordedRoute.length < 2) {
        message("No route recorded. Use /racerecord first.", COLOUR_RED);
        return;
    }

    let points = [];
    for (let i = 0; i < recordedRoute.length; i++) {
        points.push([recordedRoute[i].x, recordedRoute[i].y, recordedRoute[i].z]);
    }

    triggerNetworkEvent(
        "sarace:saveRouteUpload",
        String(requestedName || ""),
        JSON.stringify(points)
    );
});

addNetworkHandler("sarace:startRace", function(command, label, jsonPayload, gtaRace) {
    let raw = null;
    try { raw = JSON.parse(String(jsonPayload || "")); }
    catch (e) {
        message("Race data is invalid.", COLOUR_RED);
        return;
    }

    raceStartPlayback(command, label, raw, gtaRace === true);
});

addNetworkHandler("sarace:cancelRace", function() {
    raceCancelLocal(true);
});

addEventHandler("OnDrawnHUD", function(event) {
    if (routeRecording) {
        raceAddRecordedPoint(false);

        if (uiFontTitle && uiFont) {
            renderCentered(uiFontTitle, "RECORDING RACE ROUTE", 32, COLOUR_YELLOW);
            renderCentered(
                uiFont,
                recordedRoute.length + " points saved   /racestop to finish",
                68,
                COLOUR_WHITE
            );
        }
    }

    if (!serverRaceActive || !localClient.player) return;
    if (!uiFontTitle || !uiFont) return;

    try {
        let target = serverRacePoints[serverRaceIndex];
        let p = raceCurrentPosition();

        if (!target || !p) {
            raceCancelLocal(false);
            return;
        }

        let distance = raceDistance(p, target);
        let direction = raceDirectionText(p, target);
        let elapsed = (sdl.ticks - serverRaceStartedAt) / 1000.0;

        renderCentered(
            uiFontTitle,
            serverRaceGTA ? "GTA RACE" : "STREET RACE",
            32,
            COLOUR_YELLOW
        );

        renderCentered(
            uiFont,
            "CP " + serverRaceIndex + "/" + (serverRacePoints.length - 1) +
            "   " + direction + " " + Math.round(distance) + "m   " +
            elapsed.toFixed(1) + "s",
            68,
            COLOUR_WHITE
        );

        if (distance < 20.0) {
            serverRaceIndex++;

            if (serverRaceIndex >= serverRacePoints.length) {
                let command = serverRaceCommand;
                let mode = serverRaceGTA;
                raceCancelLocal(false);

                message(
                    (mode ? "GTA Race" : "Race") +
                    " finished in " + elapsed.toFixed(2) + " seconds!",
                    COLOUR_GREEN
                );

                triggerNetworkEvent("sarace:finishRace", command, mode, elapsed);
            } else {
                raceBuildCheckpointVisuals();
                raceSetBlip(serverRacePoints[serverRaceIndex]);
                raceSetGroundMarker(serverRacePoints[serverRaceIndex]);
            }
        }
    } catch (e) {
        raceCancelLocal(false);
        message("Race error: " + e, COLOUR_RED);
    }
});



addEventHandler("OnResourceStop", function(event) {
    raceRemoveBlip();
    raceClearCheckpointVisuals();
    raceRemoveGroundMarker();
});

// ============================================================
// SAME-WORLD MODES HUD / LOADOUTS
// ============================================================

const modeDMWeapons = [22, 25, 29, 31];
const modeGunGameWeapons = [22, 25, 28, 29, 30, 31, 34, 38];
const modeGangWarWeapons = [22, 28, 30, 25];

let modeScoreVisible = false;
let modeScoreText = "";
let modeScoreOpenedAt = 0;
let modeLastF3Tick = 0;
let gangWarActive = false;
let gangWarGang = "";
let gangWarStatusText = "";

function modeClearAndGive(mode, level) {
    if (!localClient.player)
        return;

    try {
        localClient.player.clearWeapons();
    } catch (e) {}

    if (mode === "free")
        return;

    try {
        if (mode === "gungame") {
            let idx = parseInt(level, 10);

            if (isNaN(idx) || idx < 0)
                idx = 0;

            if (idx >= modeGunGameWeapons.length)
                idx = modeGunGameWeapons.length - 1;

            localClient.player.giveWeapon(
                modeGunGameWeapons[idx],
                500,
                true
            );

            return;
        }

        if (mode === "gangwar") {
            for (let i = 0; i < modeGangWarWeapons.length; i++) {
                localClient.player.giveWeapon(
                    modeGangWarWeapons[i],
                    i === 0 ? 250 : 500,
                    i === 0
                );
            }

            return;
        }

        for (let i = 0; i < modeDMWeapons.length; i++) {
            localClient.player.giveWeapon(
                modeDMWeapons[i],
                i === 0 ? 250 : 500,
                i === 0
            );
        }
    } catch (e) {
        message("PvP loadout error: " + e, COLOUR_RED);
    }
}

addNetworkHandler("samode:setLoadout", function(mode, level) {
    modeClearAndGive(String(mode || "free"), Number(level || 0));
});

addNetworkHandler("samode:modeChanged", function(mode, arenaName, team) {
    gangWarActive = String(mode) === "gangwar";
    gangWarGang =
        gangWarActive ? String(team || "").toUpperCase() : "";

    if (!gangWarActive)
        gangWarStatusText = "";

    // Quietly stop local race HUD/markers when entering a PvP mode.
    try {
        if (String(mode) !== "free") {
            serverRaceActive = false;
            raceRemoveBlip();
            raceClearCheckpointVisuals();
        }
    } catch (e) {}

    // VC/SA story mission cleanup, if applicable.
    try {
        if (String(mode) !== "free" && gta.onMission) gta.cancelMission();
    } catch (e) {}

    if (String(mode) === "free") {
        message("PvP mode: Free Roam", COLOUR_GREEN);
        return;
    }

    let label = String(mode).toUpperCase();

    if (String(team || ""))
        label += " / " + String(team).toUpperCase();

    message(
        "PvP mode: " + label +
        (arenaName ? " @ " + arenaName : ""),
        COLOUR_GREEN
    );
});

addNetworkHandler("samode:showScore", function(text) {
    modeScoreText = String(text || "");
    modeScoreVisible = true;
    modeScoreOpenedAt = sdl.ticks;

    try {
        helpVisible = false;
    } catch (e) {}
});

addEventHandler("OnKeyDown", function(event, virtualKey, physicalKey, keyModifiers) {
    if (virtualKey !== SDLK_F3)
        return;

    let now = sdl.ticks;

    if ((now - modeLastF3Tick) < 350)
        return;

    modeLastF3Tick = now;

    if (modeScoreVisible) {
        modeScoreVisible = false;
        return;
    }

    triggerNetworkEvent("samode:requestScore");
});


addNetworkHandler("sagang:status", function(text) {
    gangWarStatusText = String(text || "");
});

function drawGangWarHud() {
    if (!gangWarActive || !gangWarStatusText)
        return;

    if (!uiFont || !uiFontSmall)
        return;

    if (helpVisible || modeScoreVisible)
        return;

    let y = Math.max(24, gta.height * 0.035);

    renderCentered(
        uiFont,
        "GANG WAR - " + gangWarGang,
        y,
        COLOUR_YELLOW
    );

    renderCentered(
        uiFontSmall,
        gangWarStatusText,
        y + 28,
        COLOUR_WHITE
    );
}

function modeDrawScoreboard() {
    if (!modeScoreVisible)
        return;

    if ((sdl.ticks - modeScoreOpenedAt) > 20000) {
        modeScoreVisible = false;
        return;
    }

    if (!uiFont || !uiFontTitle || !uiFontSmall)
        return;

    let startY = Math.max(55, gta.height * 0.08);

    renderCentered(
        uiFontTitle,
        "PVP SCOREBOARD",
        startY,
        COLOUR_YELLOW
    );

    let lines = modeScoreText.split("\n");
    let y = startY + 45;

    for (let i = 0; i < lines.length; i++) {
        if (!lines[i]) {
            y += 10;
            continue;
        }

        renderCentered(
            i < 3 ? uiFontSmall : uiFont,
            lines[i],
            y,
            i < 3 ? COLOUR_YELLOW : COLOUR_WHITE
        );

        y += 25;
    }

    renderCentered(
        uiFontSmall,
        "F3 - close scoreboard",
        y + 10,
        COLOUR_YELLOW
    );
}

addEventHandler("OnDrawnHUD", function(event) {
    drawGangWarHud();
    modeDrawScoreboard();
});


// ============================================================
// F4 VEHICLE SPAWNER - KEYBOARD ONLY
// Mouse support intentionally removed in GTA SA.
// ============================================================

const vspCategories = [

    {name:'SPORTS / SUPER',items:[{name:'Buffalo',model:402},{name:'Infernus',model:411},{name:'Cheetah',model:415},{name:'Banshee',model:429},{name:'Hotknife',model:434},{name:'Turismo',model:451},{name:'ZR-350',model:477},{name:'Comet',model:480},{name:'Hotring',model:494},{name:'Blista Compact',model:496},{name:'Hotring Racer A',model:502},{name:'Hotring Racer B',model:503},{name:'Bloodring Banger',model:504},{name:'Super-GT',model:506},{name:'Feltzer',model:533},{name:'Bullet',model:541},{name:'Windsor',model:555},{name:'Euros',model:587},{name:'Club',model:589},{name:'Alpha',model:602},{name:'Phoenix',model:603}]},
    {name:'TUNERS',items:[{name:'Sunrise',model:550},{name:'Uranus',model:558},{name:'Jester',model:559},{name:'Sultan',model:560},{name:'Stratum',model:561},{name:'Elegy',model:562},{name:'Flash',model:565}]},
    {name:'MUSCLE / LOWRIDERS',items:[{name:'Voodoo',model:412},{name:'Hermes',model:474},{name:'Sabre',model:475},{name:'Buccaneer',model:518},{name:'Remington',model:534},{name:'Slamvan',model:535},{name:'Blade',model:536},{name:'Clover',model:542},{name:'Hustler',model:545},{name:'Tampa',model:549},{name:'Tahoma',model:566},{name:'Savanna',model:567},{name:'Broadway',model:575},{name:'Tornado',model:576}]},
    {name:'CARS / SEDANS',items:[{name:'Landstalker',model:400},{name:'Bravura',model:401},{name:'Perrenial',model:404},{name:'Sentinel',model:405},{name:'Stretch',model:409},{name:'Manana',model:410},{name:'Esperanto',model:419},{name:'Washington',model:421},{name:'Bobcat',model:422},{name:'Premier',model:426},{name:'Previon',model:436},{name:'Stallion',model:439},{name:'Admiral',model:445},{name:'Solair',model:458},{name:'Glendale',model:466},{name:'Oceanic',model:467},{name:'Walton',model:478},{name:'Regina',model:479},{name:'Virgo',model:491},{name:'Greenwood',model:492},{name:'Elegant',model:507},{name:'Nebula',model:516},{name:'Majestic',model:517},{name:'Fortune',model:526},{name:'Cadrona',model:527},{name:'Willard',model:529},{name:'Vincent',model:540},{name:'Sadler',model:543},{name:'Intruder',model:546},{name:'Primo',model:547},{name:'Merit',model:551},{name:'Yosemite',model:554},{name:'Stafford',model:580},{name:'Emperor',model:585},{name:'Picador',model:600},{name:'Glendale Damaged',model:604},{name:'Sadler Damaged',model:605}]},
    {name:'SUV / OFFROAD',items:[{name:'BF Injection',model:424},{name:'Monster',model:444},{name:'Patriot',model:470},{name:'Rancher',model:489},{name:'Rancher 2',model:505},{name:'Sandking',model:495},{name:'Mesa',model:500},{name:'Monster 2',model:556},{name:'Monster 3',model:557},{name:'Bandito',model:568},{name:'Huntley',model:579}]},
    {name:'BIKES',items:[{name:'Pizza Boy',model:448},{name:'PCJ-600',model:461},{name:'Faggio',model:462},{name:'Freeway',model:463},{name:'Sanchez',model:468},{name:'FCR-900',model:521},{name:'NRG-500',model:522},{name:'HPV1000',model:523},{name:'BF-400',model:581},{name:'Wayfarer',model:586}]},
    {name:'BICYCLES / QUAD',items:[{name:'Quad',model:471},{name:'BMX',model:481},{name:'Bike',model:509},{name:'Mountain Bike',model:510}]},
    {name:'TRUCKS / VANS',items:[{name:'Linerunner',model:403},{name:'Dumper',model:406},{name:'Trashmaster',model:408},{name:'Pony',model:413},{name:'Mule',model:414},{name:'Moonbeam',model:418},{name:'Barracks',model:433},{name:'Rumpo',model:440},{name:'Packer',model:443},{name:'Flatbed',model:455},{name:'Yankee',model:456},{name:"Berkley's RC Van",model:459},{name:'Burrito',model:482},{name:'Camper',model:483},{name:'Boxville',model:498},{name:'Benson',model:499},{name:'Journey',model:508},{name:'Tanker',model:514},{name:'Roadtrain',model:515},{name:'Cement Truck',model:524},{name:'Tow Truck',model:525},{name:'FBI Truck',model:528},{name:'Utility Van',model:552},{name:'DFT-30',model:578},{name:'News Van',model:582},{name:'Hotdog',model:588},{name:'Boxville 2',model:609}]},
    {name:'FARM / INDUSTRIAL',items:[{name:'Baggage',model:485},{name:'Dozer',model:486},{name:'Forklift',model:530},{name:'Tractor',model:531},{name:'Combine Harvester',model:532},{name:'Vortex',model:539},{name:'Utility',model:552},{name:'Mower',model:572},{name:'Dune',model:573},{name:'Sweeper',model:574},{name:'Tug',model:583}]},
    {name:'EMERGENCY / MILITARY',items:[{name:'Firetruck',model:407},{name:'Ambulance',model:416},{name:'Enforcer',model:427},{name:'Securicar',model:428},{name:'Rhino',model:432},{name:'FBI Rancher',model:490},{name:'Police Maverick',model:497},{name:'Firetruck LA',model:544},{name:'LSPD',model:596},{name:'SFPD',model:597},{name:'LVPD',model:598},{name:'Police Ranger',model:599},{name:'S.W.A.T',model:601}]},
    {name:'PUBLIC / SERVICE',items:[{name:'Taxi',model:420},{name:'Mr. Whoopee',model:423},{name:'Bus',model:431},{name:'Coach',model:437},{name:'Cabbie',model:438},{name:'Caddy',model:457},{name:'Baggage',model:485},{name:'Kart',model:571}]},
    {name:'BOATS',items:[{name:'Predator',model:430},{name:'Squalo',model:446},{name:'Speeder',model:452},{name:'Reefer',model:453},{name:'Tropic',model:454},{name:'Coastguard',model:472},{name:'Dinghy',model:473},{name:'Marquis',model:484},{name:'Jetmax',model:493},{name:'Launch',model:595}]},
    {name:'AIRCRAFT',items:[{name:'Leviathan',model:417},{name:'Hunter',model:425},{name:'Sea Sparrow',model:447},{name:'Skimmer',model:460},{name:'Sparrow',model:469},{name:'Rustler',model:476},{name:'Maverick',model:487},{name:'News Chopper',model:488},{name:'Beagle',model:511},{name:'Cropduster',model:512},{name:'Stuntplane',model:513},{name:'Shamal',model:519},{name:'Hydra',model:520},{name:'Cargobob',model:548},{name:'Nevada',model:553},{name:'Raindance',model:563},{name:'AT-400',model:577},{name:'Andromada',model:592},{name:'Dodo',model:593}]}
];

let vspVisible = false;
let vspCategory = 0;
let vspItem = 0;

let vspTitleFont = null;
let vspSectionFont = null;
let vspFont = null;
let vspSmallFont = null;

const VSP_ROWS = 10;

function vspMakeFonts() {
    try {
        if (!vspTitleFont)
            vspTitleFont = lucasFont.createDefaultFont(30.0, "Arial", "Bold");
        if (!vspSectionFont)
            vspSectionFont = lucasFont.createDefaultFont(20.0, "Arial", "Bold");
        if (!vspFont)
            vspFont = lucasFont.createDefaultFont(18.0, "Arial", "Regular");
        if (!vspSmallFont)
            vspSmallFont = lucasFont.createDefaultFont(14.0, "Arial", "Regular");
        return true;
    } catch (e) {
        message("Vehicle spawner font error: " + e, COLOUR_RED);
        return false;
    }
}

function vspRender(font, text, x, y, width, align, colour) {
    if (!font)
        return;

    font.render(
        String(text),
        new Vec2(x, y),
        width,
        align,
        0.0,
        font.size,
        colour,
        false,
        true,
        false,
        true
    );
}

function vspLayout() {
    let width = Math.min(1180, gta.width - 50);
    let left = (gta.width - width) / 2;
    let top = Math.max(28, gta.height * 0.04);

    return {
        left: left,
        top: top,
        width: width,
        catX: left + 25,
        catWidth: 380,
        itemX: left + 465,
        itemWidth: width - 490,
        rowsY: top + 145,
        rowH: 36
    };
}

function vspCategoryData() {
    return vspCategories[vspCategory];
}

function vspWrapSelection() {
    let cat = vspCategoryData();

    if (!cat || !cat.items.length) {
        vspItem = 0;
        return;
    }

    while (vspItem < 0)
        vspItem += cat.items.length;

    while (vspItem >= cat.items.length)
        vspItem -= cat.items.length;
}

function vspChangeCategory(delta) {
    vspCategory += delta;

    while (vspCategory < 0)
        vspCategory += vspCategories.length;

    while (vspCategory >= vspCategories.length)
        vspCategory -= vspCategories.length;

    vspItem = 0;
}

function vspFirstVisibleItem() {
    let cat = vspCategoryData();

    if (!cat || cat.items.length <= VSP_ROWS)
        return 0;

    let first = vspItem - Math.floor(VSP_ROWS / 2);

    if (first < 0)
        first = 0;

    let maxFirst = cat.items.length - VSP_ROWS;

    if (first > maxFirst)
        first = maxFirst;

    return first;
}

function vspOpen() {
    if (!vspMakeFonts())
        return;

    try { if (typeof helpVisible !== "undefined") helpVisible = false; } catch (e) {}
    try { if (typeof panelVisible !== "undefined") panelVisible = false; } catch (e) {}
    try { if (typeof modeScoreVisible !== "undefined") modeScoreVisible = false; } catch (e) {}

    vspVisible = true;
}

function vspClose() {
    vspVisible = false;
}

function vspSpawnSelected() {
    let cat = vspCategoryData();

    if (!cat || !cat.items.length)
        return;

    vspWrapSelection();

    let item = cat.items[vspItem];

    triggerNetworkEvent("savsp:spawn", item.model);
    message("Spawner: " + item.name, COLOUR_GREEN);
    vspClose();
}

addNetworkHandler("savsp:toggle", function() {
    if (vspVisible)
        vspClose();
    else
        vspOpen();
});

bindKey(SDLK_F4, KEYSTATE_DOWN, function(event) {
    if (vspVisible)
        vspClose();
    else
        vspOpen();
});

bindKey(SDLK_ESCAPE, KEYSTATE_DOWN, function(event) {
    if (vspVisible)
        vspClose();
});

bindKey(SDLK_LEFT, KEYSTATE_DOWN, function(event) {
    if (!vspVisible) return;
    vspChangeCategory(-1);
});

bindKey(SDLK_RIGHT, KEYSTATE_DOWN, function(event) {
    if (!vspVisible) return;
    vspChangeCategory(1);
});

bindKey(SDLK_UP, KEYSTATE_DOWN, function(event) {
    if (!vspVisible) return;
    vspItem--;
    vspWrapSelection();
});

bindKey(SDLK_DOWN, KEYSTATE_DOWN, function(event) {
    if (!vspVisible) return;
    vspItem++;
    vspWrapSelection();
});

bindKey(SDLK_RETURN, KEYSTATE_DOWN, function(event) {
    if (vspVisible)
        vspSpawnSelected();
});

function vspDraw() {
    if (!vspVisible)
        return;

    if (!vspMakeFonts()) {
        vspClose();
        return;
    }

    let cat = vspCategoryData();

    if (!cat || !cat.items.length)
        return;

    vspWrapSelection();

    let l = vspLayout();

    vspRender(
        vspTitleFont,
        "SAN ANDREAS VEHICLE SPAWNER",
        l.left,
        l.top,
        l.width,
        0.5,
        COLOUR_YELLOW
    );

    vspRender(
        vspSmallFont,
        "www.siljo-planet.net",
        l.left,
        l.top + 42,
        l.width,
        0.5,
        COLOUR_WHITE
    );

    vspRender(
        vspSectionFont,
        "CATEGORIES",
        l.catX,
        l.top + 95,
        l.catWidth,
        0.0,
        COLOUR_YELLOW
    );

    vspRender(
        vspSectionFont,
        cat.name + "  [" + cat.items.length + "]",
        l.itemX,
        l.top + 95,
        l.itemWidth,
        0.0,
        COLOUR_YELLOW
    );

    for (let i = 0; i < vspCategories.length; i++) {
        let selected = i === vspCategory;

        vspRender(
            vspFont,
            (selected ? ">>  " : "    ") + vspCategories[i].name,
            l.catX + 8,
            l.rowsY + i * l.rowH,
            l.catWidth - 16,
            0.0,
            selected ? COLOUR_YELLOW : COLOUR_WHITE
        );
    }

    let first = vspFirstVisibleItem();
    let last = Math.min(cat.items.length, first + VSP_ROWS);

    for (let idx = first; idx < last; idx++) {
        let row = idx - first;
        let selected = idx === vspItem;
        let item = cat.items[idx];

        vspRender(
            vspFont,
            (selected ? ">>  " : "    ") + item.name + "   [ID " + item.model + "]",
            l.itemX + 8,
            l.rowsY + row * l.rowH,
            l.itemWidth - 16,
            0.0,
            selected ? COLOUR_YELLOW : COLOUR_WHITE
        );
    }

    let selectedItem = cat.items[vspItem];

    vspRender(
        vspSmallFont,
        "Selected: " + selectedItem.name + "   |   " +
        (vspItem + 1) + "/" + cat.items.length,
        l.itemX,
        l.rowsY + VSP_ROWS * l.rowH + 12,
        l.itemWidth,
        0.0,
        COLOUR_GREEN
    );

    vspRender(
        vspSmallFont,
        "LEFT / RIGHT category     UP / DOWN vehicle     ENTER spawn     F4 / ESC close",
        l.left,
        l.rowsY + VSP_ROWS * l.rowH + 54,
        l.width,
        0.5,
        COLOUR_WHITE
    );
}

addEventHandler("OnDrawnHUD", function(event) {
    vspDraw();
});
