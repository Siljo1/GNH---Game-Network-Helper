"use strict";

// www.siljo-planet.net - GTA Vice City Missions v1

addNetworkHandler("vcmissions:start", function(missionId) {
    try {
        if (gta.onMission) {
            gta.cancelMission();
        }
    } catch (e) {}

    // Short delay gives the previous mission time to clean up.
    setTimeout(function() {
        try {
            gta.startMission(missionId);
            message(
                "Starting Vice City mission " + missionId + "...",
                COLOUR_GREEN
            );
        } catch (e) {
            message(
                "Mission start failed: " + e,
                COLOUR_RED
            );
        }
    }, 300);
});

addNetworkHandler("vcmissions:cancel", function() {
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

// ============================================================
// CONSERVATIVE VICE CITY REVERSE ASSIST
// ============================================================
// Vice City's original PC physics can leave the brake applied while the
// reverse input is held on some vehicle models. The assist below does NOT
// replace normal handling. It only wakes up after the player has held the
// normal reverse key for a short time and the driven road vehicle is still
// almost stationary. Bikes, boats and aircraft are explicitly excluded.
let reverseAssistEnabled = true;
let reverseAssistHeldSince = 0;
let reverseAssistVehicle = null;
let reverseAssistEngaged = false;

const reverseAssistExcludedModels = {
    // Boats
    136:true, 160:true, 176:true, 182:true, 183:true, 184:true,
    202:true, 203:true, 214:true, 223:true,
    // Bikes
    166:true, 178:true, 191:true, 192:true, 193:true, 198:true,
    // Aircraft
    155:true, 177:true, 190:true, 199:true, 217:true, 218:true, 227:true,
    // Known non-standard/RC slots
    165:true, 171:true, 180:true, 181:true, 189:true, 194:true, 195:true, 231:true
};

function reverseAssistReset() {
    reverseAssistHeldSince = 0;
    reverseAssistVehicle = null;
    reverseAssistEngaged = false;
}

function reverseAssistRoadVehicle(vehicle) {
    try {
        let model = Number(vehicle.modelIndex);
        if (!isFinite(model)) model = Number(vehicle.model);
        return !reverseAssistExcludedModels[model];
    } catch (e) {
        return false;
    }
}

function reverseAssistTick() {
    if (!reverseAssistEnabled) {
        reverseAssistReset();
        return;
    }

    try {
        if (gta.paused) {
            reverseAssistReset();
            return;
        }
    } catch (e) {}

    try {
        if (chatInputEnabled) {
            reverseAssistReset();
            return;
        }
    } catch (e) {}

    let player = null;
    let vehicle = null;

    try {
        player = localClient.player;
        vehicle = player ? player.vehicle : null;
    } catch (e) {
        reverseAssistReset();
        return;
    }

    // Never influence a passenger's vehicle.
    if (!player || !vehicle || Number(player.seat) !== 0 || !reverseAssistRoadVehicle(vehicle)) {
        reverseAssistReset();
        return;
    }

    let reverseHeld = false;
    try {
        // Default keyboard mappings. Supporting both also makes the helper
        // useful for players who use the arrow-key driving layout.
        reverseHeld = isKeyDown(SDLK_s) || isKeyDown(SDLK_DOWN);
    } catch (e) {}

    if (!reverseHeld) {
        reverseAssistReset();
        return;
    }

    let now = sdl.ticks;

    if (reverseAssistVehicle !== vehicle) {
        reverseAssistVehicle = vehicle;
        reverseAssistHeldSince = now;
        reverseAssistEngaged = false;
        return;
    }

    if (!reverseAssistHeldSince)
        reverseAssistHeldSince = now;

    let vel;
    try {
        vel = vehicle.velocity;
    } catch (e) {
        reverseAssistReset();
        return;
    }

    let vx = Number(vel.x) || 0.0;
    let vy = Number(vel.y) || 0.0;
    let vz = Number(vel.z) || 0.0;
    let horizontalSpeed = Math.sqrt(vx * vx + vy * vy);

    // Normal cars get more than half a second to reverse by themselves.
    // Only a car that is still effectively stuck is marked for assistance.
    if (!reverseAssistEngaged) {
        if ((now - reverseAssistHeldSince) < 600)
            return;

        if (horizontalSpeed > 0.022)
            return;

        reverseAssistEngaged = true;
    }

    let heading;
    try {
        heading = Number(vehicle.heading);
    } catch (e) {
        reverseAssistReset();
        return;
    }

    if (!isFinite(heading)) {
        reverseAssistReset();
        return;
    }

    // GTAC angles are radians. GTA III/VC heading 0 points along +Y;
    // therefore this vector points directly backwards from the car.
    let reverseX = Math.sin(heading);
    let reverseY = -Math.cos(heading);
    let reverseComponent = vx * reverseX + vy * reverseY;

    // A gentle minimum reverse speed. If the game's own physics already
    // produces a stronger reverse movement, leave it entirely alone.
    const MIN_REVERSE_SPEED = 0.040;

    if (reverseComponent >= MIN_REVERSE_SPEED)
        return;

    // Preserve tiny sideways motion rather than zeroing all vehicle physics.
    let sideX = vx - reverseX * reverseComponent;
    let sideY = vy - reverseY * reverseComponent;
    let sideSpeed = Math.sqrt(sideX * sideX + sideY * sideY);

    if (sideSpeed > 0.025) {
        let scale = 0.025 / sideSpeed;
        sideX *= scale;
        sideY *= scale;
    }

    vehicle.velocity = new Vec3(
        reverseX * MIN_REVERSE_SPEED + sideX,
        reverseY * MIN_REVERSE_SPEED + sideY,
        vz
    );
}

setInterval(reverseAssistTick, 50);

addNetworkHandler("vcmissions:toggleReverseAssist", function() {
    reverseAssistEnabled = !reverseAssistEnabled;
    reverseAssistReset();
    message(
        "VC reverse assist: " + (reverseAssistEnabled ? "ON" : "OFF"),
        reverseAssistEnabled ? COLOUR_GREEN : COLOUR_YELLOW
    );
});

// Centered help HUD - same lucasFont renderer that works on the GTA III server.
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

addNetworkHandler("vcmissions:showHelp", function() {
    showHelpPanel();
});

// F1 through the raw client key event instead of bindKey.
// OnKeyDown repeats while held, so debounce it.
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

    // Auto-close after 30 seconds, same behaviour as GTA III.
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
        let startY = Math.max(70, gta.height * 0.13);

        renderCentered(
            uiFontTitle,
            "www.siljo-planet.net - GTA VICE CITY MISSIONS",
            startY,
            COLOUR_YELLOW
        );

        let lines = [
            "/mission <id> - start playable mission",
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
            "/reversefix - toggle safe reverse assist",
            "/locations - teleport list",
            "/oceanbeach /vicepoint /downtown",
            "/littlehavana /airport",
            "/racerecord /racestop /racesave [name]",
            "/races /myraces /raceplay <race>",
            "/gtarace <race> /gtaraces /racecancel",
            "/modes /arenas - PvP modes and arenas",
            "/dm [1-3] /tdm [red|blue] [1-3]",
            "/gungame [1-3] /leavemode /score (F3)",
            "/leavedm /leavetdm /leavegungame",
            "/respawn - respawn at Vice City start"
        ];

        let y = startY + 42;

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
    }
    catch (e) {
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
    if (!point) return;

    try {
        serverRaceBlip = gta.createBlip(
            new Vec3(point.x, point.y, point.z),
            0,
            3,
            4
        );
    } catch (e) {
        // GTA IV builds may not expose the same high-level blip helper.
        // The HUD still shows direction and distance.
        serverRaceBlip = null;
    }
}

function raceCancelLocal(showText) {
    serverRaceActive = false;
    serverRacePoints = [];
    serverRaceIndex = 0;
    raceRemoveBlip();
    if (showText) message("Race cancelled.", COLOUR_YELLOW);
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
    raceSetBlip(points[1]);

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
}

addNetworkHandler("vcrace:recordStart", function() {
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

addNetworkHandler("vcrace:recordStop", function() {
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

addNetworkHandler("vcrace:recordClear", function() {
    routeRecording = false;
    recordedRoute = [];
    recordLastPoint = null;
    message("Local race recording cleared.", COLOUR_GREEN);
});

addNetworkHandler("vcrace:requestRouteUpload", function(requestedName) {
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
        "vcrace:saveRouteUpload",
        String(requestedName || ""),
        JSON.stringify(points)
    );
});

addNetworkHandler("vcrace:startRace", function(command, label, jsonPayload, gtaRace) {
    let raw = null;
    try { raw = JSON.parse(String(jsonPayload || "")); }
    catch (e) {
        message("Race data is invalid.", COLOUR_RED);
        return;
    }

    raceStartPlayback(command, label, raw, gtaRace === true);
});

addNetworkHandler("vcrace:cancelRace", function() {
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

                triggerNetworkEvent("vcrace:finishRace", command, mode, elapsed);
            } else {
                raceSetBlip(serverRacePoints[serverRaceIndex]);
            }
        }
    } catch (e) {
        raceCancelLocal(false);
        message("Race error: " + e, COLOUR_RED);
    }
});


// ============================================================
// SAME-WORLD MODES HUD / LOADOUTS
// ============================================================

const modeDMWeapons = [17, 19, 25, 26];
const modeGunGameWeapons = [17, 19, 22, 25, 26, 28, 30, 33];

let modeScoreVisible = false;
let modeScoreText = "";
let modeScoreOpenedAt = 0;
let modeLastF3Tick = 0;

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

addNetworkHandler("vcmode:setLoadout", function(mode, level) {
    modeClearAndGive(String(mode || "free"), Number(level || 0));
});

addNetworkHandler("vcmode:modeChanged", function(mode, arenaName, team) {
    // Quietly stop local race HUD/markers when entering a PvP mode.
    try {
        if (String(mode) !== "free") {
            serverRaceActive = false;
            raceRemoveBlip();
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

addNetworkHandler("vcmode:showScore", function(text) {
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

    triggerNetworkEvent("vcmode:requestScore");
});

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
            i < 2 ? uiFontSmall : uiFont,
            lines[i],
            y,
            i < 2 ? COLOUR_YELLOW : COLOUR_WHITE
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
    modeDrawScoreboard();
});


// ============================================================
// F4 VEHICLE SPAWNER - PRETTY MENU
// ============================================================

const vspCategories = [
    {name:'SPORTS / SUPER',items:[{name:'Stinger',model:132},{name:'Infernus',model:141},{name:'Cheetah',model:145},{name:'Banshee',model:159},{name:'Sentinel XS',model:174},{name:'Sabre Turbo',model:206},{name:'Phoenix',model:207},{name:'Comet',model:210},{name:'Deluxo',model:211},{name:'Hotring Racer 1',model:224},{name:'Hotring Racer 2',model:232},{name:'Hotring Racer 3',model:233},{name:'VCPD Cheetah',model:236}]},
    {name:'CARS',items:[{name:'Landstalker',model:130},{name:'Idaho',model:131},{name:'Perennial',model:134},{name:'Sentinel',model:135},{name:'Stretch',model:139},{name:'Manana',model:140},{name:'Voodoo',model:142},{name:'Esperanto',model:149},{name:'Washington',model:151},{name:'Bobcat',model:152},{name:'Stallion',model:169},{name:'Romero Hearse',model:172},{name:'Admiral',model:175},{name:'Glendale',model:196},{name:'Oceanic',model:197},{name:'Love Fist',model:201},{name:'Hermes',model:204},{name:'Sabre',model:205},{name:'Walton',model:208},{name:'Regina',model:209},{name:'Rancher',model:219},{name:'Virgo',model:221},{name:'Greenwood',model:222},{name:'Sandking',model:225},{name:'Blista Compact',model:226},{name:'Mesa Grande',model:230},{name:'Bloodring Banger 1',model:234},{name:'Bloodring Banger 2',model:235}]},
    {name:'OFFROAD / GANG',items:[{name:'BF Injection',model:154},{name:'Cuban Hermes',model:164},{name:'Patriot',model:200}]},
    {name:'BIKES',items:[{name:'Angel',model:166},{name:'Pizza Boy',model:178},{name:'PCJ-600',model:191},{name:'Faggio',model:192},{name:'Freeway',model:193},{name:'Sanchez',model:198}]},
    {name:'VANS / TRUCKS',items:[{name:'Linerunner',model:133},{name:'Trashmaster',model:138},{name:'Pony',model:143},{name:'Mule',model:144},{name:'Moonbeam',model:148},{name:'Rumpo',model:170},{name:'Packer',model:173},{name:'Gang Burrito',model:179},{name:'Flatbed',model:185},{name:'Yankee',model:186},{name:'Top Fun',model:189},{name:'Burrito',model:212},{name:'Spand Express',model:213},{name:'Boxville',model:228},{name:'Benson',model:229}]},
    {name:'EMERGENCY',items:[{name:'Firetruck',model:137},{name:'Ambulance',model:146},{name:'FBI Washington',model:147},{name:'Police',model:156},{name:'Enforcer',model:157},{name:'Securicar',model:158},{name:'Rhino',model:162},{name:'Barracks',model:163},{name:'FBI Rancher',model:220}]},
    {name:'PUBLIC / SERVICE',items:[{name:'Taxi',model:150},{name:'Mr. Whoopee',model:153},{name:'Bus',model:161},{name:'Coach',model:167},{name:'Cabbie',model:168},{name:'Caddy',model:187},{name:'Zebra Cab',model:188},{name:'Baggage Handler',model:215},{name:'Kaufman Cab',model:216}]},
    {name:'BOATS',items:[{name:'Rio',model:136},{name:'Predator',model:160},{name:'Squalo',model:176},{name:'Speeder',model:182},{name:'Reefer',model:183},{name:'Tropic',model:184},{name:'Coast Guard',model:202},{name:'Dinghy',model:203},{name:'Marquis',model:214},{name:'Cuban Jetmax',model:223}]},
    {name:'AIRCRAFT',items:[{name:'Hunter',model:155},{name:'Sea Sparrow',model:177},{name:'Skimmer',model:190},{name:'Sparrow',model:199},{name:'Maverick',model:217},{name:'VCN Maverick',model:218},{name:'Police Maverick',model:227}]}
];

let vspVisible = false;
let vspCategory = 0;
let vspItem = 0;
let vspHoverCategory = -1;
let vspHoverItem = -1;
let vspLastClickTick = 0;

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
        left:left,
        top:top,
        width:width,
        catX:left + 25,
        catWidth:370,
        itemX:left + 455,
        itemWidth:width - 480,
        rowsY:top + 145,
        rowH:38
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

function vspSetCategory(index) {
    if (index < 0 || index >= vspCategories.length)
        return;

    vspCategory = index;
    vspItem = 0;
    vspHoverItem = -1;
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


function vspCurrentCursor() {
    try {
        return gui.cursorPosition;
    } catch (e) {
        return null;
    }
}


function vspHitTest(cursor) {
    vspHoverCategory = -1;
    vspHoverItem = -1;

    if (!vspVisible || !cursor)
        return;

    let l = vspLayout();

    if (
        cursor.x >= l.catX &&
        cursor.x <= l.catX + l.catWidth
    ) {
        let row = Math.floor((cursor.y - l.rowsY) / l.rowH);

        if (row >= 0 && row < vspCategories.length)
            vspHoverCategory = row;
    }

    let cat = vspCategoryData();
    let first = vspFirstVisibleItem();
    let count = Math.min(VSP_ROWS, cat.items.length - first);

    if (
        cursor.x >= l.itemX &&
        cursor.x <= l.itemX + l.itemWidth
    ) {
        let row = Math.floor((cursor.y - l.rowsY) / l.rowH);

        if (row >= 0 && row < count)
            vspHoverItem = first + row;
    }
}

function vspOpen() {
    if (!vspMakeFonts())
        return;

    try { if (typeof helpVisible !== "undefined") helpVisible = false; } catch (e) {}
    try { if (typeof panelVisible !== "undefined") panelVisible = false; } catch (e) {}
    try { if (typeof modeScoreVisible !== "undefined") modeScoreVisible = false; } catch (e) {}

    vspVisible = true;
    vspHoverCategory = -1;
    vspHoverItem = -1;


    try { gui.showCursor(true, false); } catch (e) {}

}

function vspClose() {
    vspVisible = false;
    vspHoverCategory = -1;
    vspHoverItem = -1;
    try { gui.showCursor(false, true); } catch (e) {}

}

function vspSpawnSelected() {
    let cat = vspCategoryData();

    if (!cat || !cat.items.length)
        return;

    vspWrapSelection();

    let item = cat.items[vspItem];

    triggerNetworkEvent("vcvsp:spawn", item.model);
    message("Spawner: " + item.name, COLOUR_GREEN);

    // Close after spawn so gameplay controls are restored immediately.
    vspClose();
}

function vspHandleClick() {
    if (!vspVisible)
        return;

    let now = sdl.ticks;

    if ((now - vspLastClickTick) < 180)
        return;

    vspLastClickTick = now;

    let cursor = vspCurrentCursor();
    vspHitTest(cursor);

    if (vspHoverCategory >= 0) {
        vspSetCategory(vspHoverCategory);
        return;
    }

    if (vspHoverItem >= 0) {
        vspItem = vspHoverItem;
        vspSpawnSelected();
    }
}

addNetworkHandler("vcvsp:toggle", function() {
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


addEventHandler("OnCursorMove", function(event, coordinates) {
    if (!vspVisible)
        return;

    vspHitTest(coordinates);
});

addEventHandler("OnCursorUp", function(event, button) {
    if (!vspVisible)
        return;

    vspHandleClick();
});

addEventHandler("OnMouseUp", function(event, mouse, button) {
    if (!vspVisible || button !== 0)
        return;

    vspHandleClick();
});


addEventHandler("OnMouseWheel", function(event, mouse, deltaCoordinates, flipped) {
    if (!vspVisible || !deltaCoordinates)
        return;

    let dy = Number(deltaCoordinates.y || 0);

    if (flipped)
        dy = -dy;

    if (dy > 0)
        vspItem--;
    else if (dy < 0)
        vspItem++;

    vspWrapSelection();
});

addEventHandler("OnResourceStop", function(event) {
    if (vspVisible)
        vspClose();
});

function vspDraw() {
    if (!vspVisible)
        return;

    if (!vspMakeFonts()) {
        vspClose();
        return;
    }

    let cursor = vspCurrentCursor();
    vspHitTest(cursor);

    let cat = vspCategoryData();

    if (!cat || !cat.items.length)
        return;

    vspWrapSelection();

    let l = vspLayout();

    vspRender(
        vspTitleFont,
        "VICE CITY VEHICLE SPAWNER - 100 DRIVEABLE",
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
        vspSmallFont,
        "--------------------------------------------------------------------------------",
        l.left,
        l.top + 68,
        l.width,
        0.5,
        COLOUR_YELLOW
    );

    vspRender(
        vspSectionFont,
        "CATEGORIES",
        l.catX,
        l.top + 100,
        l.catWidth,
        0.0,
        COLOUR_YELLOW
    );

    vspRender(
        vspSectionFont,
        cat.name + "   [" + cat.items.length + "]",
        l.itemX,
        l.top + 100,
        l.itemWidth,
        0.0,
        COLOUR_YELLOW
    );

    for (let i = 0; i < vspCategories.length; i++) {
        let selected = i === vspCategory;
        let hovered = i === vspHoverCategory;

        vspRender(
            vspFont,
            (selected ? ">>  " : "    ") + vspCategories[i].name,
            l.catX + 8,
            l.rowsY + i * l.rowH,
            l.catWidth - 16,
            0.0,
            (selected || hovered) ? COLOUR_YELLOW : COLOUR_WHITE
        );
    }

    let first = vspFirstVisibleItem();
    let last = Math.min(cat.items.length, first + VSP_ROWS);

    for (let idx = first; idx < last; idx++) {
        let row = idx - first;
        let selected = idx === vspItem;
        let hovered = idx === vspHoverItem;
        let item = cat.items[idx];

        vspRender(
            vspFont,
            (selected ? ">>  " : "    ") +
            item.name + "   [ID " + item.model + "]",
            l.itemX + 8,
            l.rowsY + row * l.rowH,
            l.itemWidth - 16,
            0.0,
            (selected || hovered) ? COLOUR_YELLOW : COLOUR_WHITE
        );
    }

    let selectedItem = cat.items[vspItem];

    vspRender(
        vspSmallFont,
        "Selected: " + selectedItem.name +
        "   |   " + (vspItem + 1) + "/" + cat.items.length,
        l.itemX,
        l.rowsY + VSP_ROWS * l.rowH + 12,
        l.itemWidth,
        0.0,
        COLOUR_GREEN
    );

    vspRender(
        vspSmallFont,
        "CLICK = spawn     WHEEL = scroll     ARROWS + ENTER = fallback     F4 / ESC = close",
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
