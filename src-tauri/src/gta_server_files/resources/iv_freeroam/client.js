"use strict";

// www.siljo-planet.net - GTA IV Complete Edition Free Roam v1

let helpVisible = false;
let helpOpenedAt = 0;
let lastF1Tick = 0;

let uiFontTitle = null;
let uiFont = null;
let uiFontSmall = null;

function makeFonts() {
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
    makeFonts();
});

bindEventHandler("OnResourceReady", thisResource, function(event, resource) {
    if (!uiFont)
        makeFonts();

    // Complete Edition: tell the unified server which episode the
    // player selected. gta.ivEpisode is client-side/read-only in GTAC.
    setTimeout(function() {
        try {
            triggerNetworkEvent("ivfree:episode", gta.ivEpisode);
        } catch (e) {}
    }, 300);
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

addNetworkHandler("ivfree:showHelp", function() {
    helpVisible = true;
    helpOpenedAt = sdl.ticks;
});

addNetworkHandler("ivfree:giveWeapon", function(id, ammo) {
    try {
        if (!localClient.player)
            return;

        localClient.player.giveWeapon(id, ammo, true);
        message(
            "Weapon " + id + " received (" + ammo + " ammo).",
            COLOUR_GREEN
        );
    } catch (e) {
        message("Weapon failed: " + e, COLOUR_RED);
    }
});

addNetworkHandler("ivfree:weapons", function(heavy) {
    try {
        if (!localClient.player)
            return;

        localClient.player.giveWeapon(7, 250, true);   // pistol
        localClient.player.giveWeapon(10, 120, false); // shotgun
        localClient.player.giveWeapon(13, 500, false); // MP5
        localClient.player.giveWeapon(15, 500, false); // M4

        if (heavy) {
            localClient.player.giveWeapon(16, 100, false); // sniper
            localClient.player.giveWeapon(18, 25, false);  // RPG
            localClient.player.giveWeapon(4, 20, false);   // grenades
        }

        message(
            heavy ? "Heavy loadout received." : "Weapon loadout received.",
            COLOUR_GREEN
        );
    } catch (e) {
        message("Weapon loadout failed: " + e, COLOUR_RED);
    }
});

addEventHandler("OnKeyDown", function(event, virtualKey, physicalKey, keyModifiers) {
    if (virtualKey !== SDLK_F1)
        return;

    let now = sdl.ticks;

    if ((now - lastF1Tick) < 350)
        return;

    lastF1Tick = now;
    helpVisible = !helpVisible;

    if (helpVisible)
        helpOpenedAt = now;
});

function drawHelp() {
    if (!helpVisible)
        return;

    if ((sdl.ticks - helpOpenedAt) > 30000) {
        helpVisible = false;
        return;
    }

    if (!uiFont || !uiFontTitle || !uiFontSmall) {
        if (!makeFonts()) {
            helpVisible = false;
            return;
        }
    }

    let startY = Math.max(55, gta.height * 0.08);

    renderCentered(
        uiFontTitle,
        "www.siljo-planet.net - GTA IV COMPLETE EDITION / ALL EPISODES",
        startY,
        COLOUR_YELLOW
    );

    let lines = [
        "F4 - vehicle spawner menu (/vspawn)",
        "/car <name|hash> /randomcar /garage",
        "/weapons /heavy",
        "/weapon <name|id> [ammo] /weaponlist",
        "/skin <index> /randomskin /skins",
        "/episode - show selected Complete Edition episode",
        "/broker - teleport to Broker",
        "/goto <x> <y> <z> - custom teleport",
        "/coords - show current coordinates",
        "/racerecord /racestop /racesave [name]",
        "/races /myraces /raceplay <race>",
        "/gtarace <race> /gtaraces /racecancel",
        "/forklift [savedrace] - Francis Airport Forklift Race xD",
        "/forkliftcancel - cancel Forklift Race",
        "/modes /arenas - PvP modes and arenas",
        "/dm [1-3] /tdm [red|blue] [1-3]",
        "/gungame [1-3] /leavemode /score (F3)",
            "/leavedm /leavetdm /leavegungame",
        "/respawn - respawn in Broker",
    ];

    let y = startY + 48;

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

addEventHandler("OnDrawnHUD", function(event) {
    drawHelp();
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
let serverRaceBlip = 0;
let serverRaceCheckpointBlips = [];

// GTA IV race visuals use IV-native blips/checkpoints. gta.createBlip()
// is mainly documented for III/VC/SA, while IV exposes addBlipForCoord()
// and drawCheckpointWithAlpha() directly.
const IV_RACE_MAP_BLIP_LIMIT = 50;
const IV_BLIP_WAYPOINT = 8;
const IV_BLIP_OBJECTIVE = 3;
const IV_BLIP_FINISH_LINE = 65;

// GTA IV Forklift Race vehicle is deliberately client-local.
// This bypasses the high-level createVehicle colour-randomisation
// failure for model 1491375716 on affected GTAC builds.
let ivForkliftLocalVehicle = null;
const IV_FORKLIFT_MODEL = 1491375716;

function ivForkliftDestroyLocal() {
    if (!ivForkliftLocalVehicle)
        return;

    try {
        destroyElement(ivForkliftLocalVehicle);
    } catch (e) {
        try {
            natives.deleteCar(ivForkliftLocalVehicle);
        } catch (ignored) {}
    }

    ivForkliftLocalVehicle = null;
}

function ivForkliftCreateLocal(model, x, y, z, heading, raceMode) {
    ivForkliftDestroyLocal();

    model = Number(model);
    x = Number(x);
    y = Number(y);
    z = Number(z);
    heading = Number(heading);

    if (!isFinite(model) || model !== IV_FORKLIFT_MODEL) {
        message("Forklift model data is invalid.", COLOUR_RED);
        return;
    }

    try {
        // Stream the distant airport collision before placing the vehicle.
        try { natives.loadScene(new Vec3(x, y, z + 2.0)); } catch (ignored) {}
        natives.requestModel(model);
        natives.loadAllObjectsNow();
    } catch (e) {
        message("Forklift model load failed: " + e, COLOUR_RED);
        return;
    }

    try {
        // Spawn slightly high, then let GTA IV resolve the real road/tarmac Z.
        let spawnPos = new Vec3(x, y, z + 3.0);

        // createVehicle2 is the GTAC GTA IV helper used by the official
        // native examples. If a build does not expose it, try CREATE_CAR
        // directly; both paths bypass high-level vehicle creation colour randomising.
        if (typeof createVehicle2 === "function") {
            ivForkliftLocalVehicle = createVehicle2(
                model,
                spawnPos,
                true
            );
        } else if (
            typeof natives !== "undefined" &&
            typeof natives.createCar === "function"
        ) {
            ivForkliftLocalVehicle = natives.createCar(
                model,
                spawnPos,
                true
            );
        } else {
            throw new Error("no GTA IV native vehicle creation helper is available");
        }

        if (!ivForkliftLocalVehicle)
            throw new Error("native vehicle creation returned no vehicle");

        try { natives.setCarAsMissionCar(ivForkliftLocalVehicle); } catch (e) {}
        try { natives.setCarHeading(ivForkliftLocalVehicle, heading); } catch (e) {
            try { ivForkliftLocalVehicle.heading = heading; } catch (ignored) {}
        }
        try { natives.setCarOnGroundProperly(ivForkliftLocalVehicle); } catch (e) {}
        try { natives.setCarEngineOn(ivForkliftLocalVehicle, false, true); } catch (e) {}

        // A second ground snap after collision streaming is more reliable
        // when teleporting from another island. If the selected airport XY
        // ever resolves to water, fall back to the airport parking entrance,
        // which is a known land position, and snap again.
        setTimeout(function() {
            try {
                if (!ivForkliftLocalVehicle)
                    return;

                natives.setCarOnGroundProperly(ivForkliftLocalVehicle);

                let inWater = false;
                try { inWater = natives.isCarInWater(ivForkliftLocalVehicle) === true; }
                catch (ignored) {}

                if (inWater) {
                    let backup = new Vec3(2317.8, 336.9, 12.0);
                    try { natives.loadScene(backup); } catch (ignored) {}
                    try { natives.setCarCoordinates(ivForkliftLocalVehicle, backup); }
                    catch (ignored) {
                        try { ivForkliftLocalVehicle.position = backup; } catch (ignored2) {}
                    }
                    try { natives.setCarOnGroundProperly(ivForkliftLocalVehicle); } catch (ignored) {}
                    message("Airport tarmac fallback used: moved forklift onto land.", COLOUR_YELLOW);
                }
            } catch (e) {}
        }, 240);

        setTimeout(function() {
            try {
                if (!localClient.player || !ivForkliftLocalVehicle)
                    return;

                natives.warpCharIntoCar(
                    localClient.player,
                    ivForkliftLocalVehicle
                );

                if (raceMode) {
                    let fp = null;
                    try { fp = ivForkliftLocalVehicle.position; } catch (ignored) {}
                    if (fp) {
                        message(
                            "Forklift landed at " +
                            Number(fp.x).toFixed(1) + ", " +
                            Number(fp.y).toFixed(1) + ", " +
                            Number(fp.z).toFixed(1),
                            COLOUR_GREEN
                        );
                    }
                    message(
                        "Forklift ready at Francis International Airport - GO when countdown ends!",
                        COLOUR_GREEN
                    );
                    triggerNetworkEvent("ivforklift:ready");
                } else {
                    message(
                        "Spawner: Forklift ready - you are in the driver seat.",
                        COLOUR_GREEN
                    );
                }
            } catch (e) {
                message("Forklift enter failed: " + e, COLOUR_RED);
            }
        }, 550);
    } catch (e) {
        ivForkliftLocalVehicle = null;
        message("Forklift native spawn failed: " + e, COLOUR_RED);
    } finally {
        try { natives.markModelAsNoLongerNeeded(model); } catch (e) {}
    }
}

addNetworkHandler("ivforklift:prepare", function(model, x, y, z, heading) {
    // No server-side respawn: create on the streamed tarmac and warp the
    // existing player directly into the vehicle.
    ivForkliftCreateLocal(model, x, y, z, heading, true);
});

// F4 vehicle spawner uses the same client-native creation/warp strategy
// that is confirmed to work for the forklift on this GTAC build.
let ivSpawnerLocalVehicle = null;

function ivSpawnerDestroyLocal() {
    if (!ivSpawnerLocalVehicle)
        return;

    try {
        destroyElement(ivSpawnerLocalVehicle);
    } catch (e) {
        try { natives.deleteCar(ivSpawnerLocalVehicle); } catch (ignored) {}
    }

    ivSpawnerLocalVehicle = null;
}

function ivSpawnerCreateLocal(model, x, y, z, heading) {
    ivSpawnerDestroyLocal();

    model = Number(model);
    x = Number(x);
    y = Number(y);
    z = Number(z);
    heading = Number(heading) || 0.0;

    if (!isFinite(model) || !isFinite(x) || !isFinite(y) || !isFinite(z)) {
        message("Spawner: invalid vehicle data.", COLOUR_RED);
        return;
    }

    try {
        let spawnPos = new Vec3(x + 2.5, y + 1.0, z + 1.0);
        try { natives.loadScene(spawnPos); } catch (ignored) {}
        natives.requestModel(model);
        natives.loadAllObjectsNow();

        if (typeof createVehicle2 === "function") {
            ivSpawnerLocalVehicle = createVehicle2(model, spawnPos, true);
        } else if (typeof natives.createCar === "function") {
            ivSpawnerLocalVehicle = natives.createCar(model, spawnPos, true);
        } else {
            throw new Error("no GTA IV native vehicle creation helper is available");
        }

        if (!ivSpawnerLocalVehicle)
            throw new Error("native vehicle creation returned no vehicle");

        try { natives.setCarAsMissionCar(ivSpawnerLocalVehicle); } catch (e) {}
        try { natives.setCarHeading(ivSpawnerLocalVehicle, heading); } catch (e) {
            try { ivSpawnerLocalVehicle.heading = heading; } catch (ignored) {}
        }

        // Ground vehicles get snapped onto the road. For helis/boats the
        // native check prevents forcing them through the world.
        let groundVehicle = true;
        try {
            if (natives.isThisModelAHeli(model) ||
                natives.isThisModelAPlane(model) ||
                natives.isThisModelABoat(model))
                groundVehicle = false;
        } catch (e) {}

        if (groundVehicle) {
            try { natives.setCarOnGroundProperly(ivSpawnerLocalVehicle); } catch (e) {}
        }

        setTimeout(function() {
            try {
                if (!localClient.player || !ivSpawnerLocalVehicle)
                    return;

                if (groundVehicle) {
                    try { natives.setCarOnGroundProperly(ivSpawnerLocalVehicle); } catch (e) {}
                }

                // This is the same driver-seat native that already works for
                // /forklift on the user's build.
                natives.warpCharIntoCar(localClient.player, ivSpawnerLocalVehicle);
                message("Spawner: vehicle ready - driver seat.", COLOUR_GREEN);
            } catch (e) {
                message("Spawner enter failed: " + e, COLOUR_RED);
            }
        }, 300);
    } catch (e) {
        ivSpawnerLocalVehicle = null;
        message("Spawner native spawn failed: " + e, COLOUR_RED);
    } finally {
        try { natives.markModelAsNoLongerNeeded(model); } catch (e) {}
    }
}

addNetworkHandler("ivvsp:spawnLocalVehicle", function(model, x, y, z, heading) {
    ivSpawnerCreateLocal(
        model,
        Number(x),
        Number(y),
        Number(z),
        Number(heading) || 0.0
    );
});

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

function raceRemoveNativeBlip(blip) {
    if (!blip)
        return;

    try { natives.setRoute(blip, false); } catch (e) {}

    try {
        natives.removeBlip(blip);
        return;
    } catch (e) {}

    try { natives.removeBlipAndClearIndex(blip); } catch (e) {}
}

function raceRemoveBlip() {
    if (!serverRaceBlip)
        return;

    raceRemoveNativeBlip(serverRaceBlip);
    serverRaceBlip = 0;
}

function raceCreateMapBlip(point, sprite, scale, name, route) {
    if (!point)
        return 0;

    let blip = 0;

    try {
        blip = natives.addBlipForCoord(
            new Vec3(Number(point.x), Number(point.y), Number(point.z))
        );
    } catch (e) {
        return 0;
    }

    if (!blip)
        return 0;

    try { natives.changeBlipSprite(blip, Number(sprite)); } catch (e) {}
    try { natives.changeBlipScale(blip, Number(scale)); } catch (e) {}
    try { natives.changeBlipDisplay(blip, 2); } catch (e) {}
    try { natives.setBlipAsShortRange(blip, false); } catch (e) {}
    try { natives.setBlipMarkerLongDistance(blip, true); } catch (e) {}
    try { natives.changeBlipNameFromAscii(blip, String(name || "CHECKPOINT")); } catch (e) {}

    if (route === true) {
        try { natives.setRoute(blip, true); } catch (e) {}
    }

    return blip;
}

function raceSetBlip(point) {
    raceRemoveBlip();

    if (!point)
        return;

    serverRaceBlip = raceCreateMapBlip(
        point,
        IV_BLIP_WAYPOINT,
        0.9,
        "CURRENT CHECKPOINT",
        true
    );
}

function raceClearCheckpointVisuals() {
    for (let i = 0; i < serverRaceCheckpointBlips.length; i++)
        raceRemoveNativeBlip(serverRaceCheckpointBlips[i]);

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

    let mapEnd = Math.min(
        serverRacePoints.length,
        serverRaceIndex + IV_RACE_MAP_BLIP_LIMIT
    );

    for (let i = serverRaceIndex + 1; i < mapEnd; i++) {
        let p = serverRacePoints[i];
        let isFinish = (i === serverRacePoints.length - 1);
        let blip = raceCreateMapBlip(
            p,
            isFinish ? IV_BLIP_FINISH_LINE : IV_BLIP_OBJECTIVE,
            isFinish ? 0.75 : 0.55,
            isFinish ? "FINISH" : ("CHECKPOINT " + i),
            false
        );

        if (blip)
            serverRaceCheckpointBlips.push(blip);
    }
}

function raceDrawWorldCheckpoint(point) {
    if (!point)
        return;

    try {
        // IV's native checkpoint is rendered every frame. A slightly larger
        // yellow marker is easy to see from a slow utility vehicle.
        natives.drawCheckpointWithAlpha(
            new Vec3(Number(point.x), Number(point.y), Number(point.z) + 0.25),
            5.5,
            255,
            220,
            0,
            210
        );
    } catch (e) {
        try {
            natives.drawCheckpoint(
                new Vec3(Number(point.x), Number(point.y), Number(point.z) + 0.25),
                5.5,
                255,
                220,
                0
            );
        } catch (ignored) {}
    }
}

function raceCancelLocal(showText) {
    let wasForklift = String(serverRaceCommand || "") === "forklift";

    serverRaceActive = false;
    serverRacePoints = [];
    serverRaceIndex = 0;
    raceRemoveBlip();
    raceClearCheckpointVisuals();

    if (wasForklift)
        ivForkliftDestroyLocal();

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
    raceBuildCheckpointVisuals();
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

    message(
        "Checkpoint is visible in the world; the current and upcoming CPs are on radar/map.",
        COLOUR_YELLOW
    );
}

addNetworkHandler("ivrace:recordStart", function() {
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

addNetworkHandler("ivrace:recordStop", function() {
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

addNetworkHandler("ivrace:recordClear", function() {
    routeRecording = false;
    recordedRoute = [];
    recordLastPoint = null;
    message("Local race recording cleared.", COLOUR_GREEN);
});

addNetworkHandler("ivrace:requestRouteUpload", function(requestedName) {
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
        "ivrace:saveRouteUpload",
        String(requestedName || ""),
        JSON.stringify(points)
    );
});

addNetworkHandler("ivrace:startRace", function(command, label, jsonPayload, gtaRace) {
    let raw = null;
    try { raw = JSON.parse(String(jsonPayload || "")); }
    catch (e) {
        message("Race data is invalid.", COLOUR_RED);
        return;
    }

    raceStartPlayback(command, label, raw, gtaRace === true);
});

addNetworkHandler("ivrace:cancelRace", function() {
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

        raceDrawWorldCheckpoint(target);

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

                triggerNetworkEvent("ivrace:finishRace", command, mode, elapsed);
            } else {
                raceBuildCheckpointVisuals();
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

const modeDMWeapons = [7, 10, 13, 15];
const modeGunGameWeapons = [7, 10, 12, 13, 14, 15, 16, 18];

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

addNetworkHandler("ivmode:setLoadout", function(mode, level) {
    modeClearAndGive(String(mode || "free"), Number(level || 0));
});

addNetworkHandler("ivmode:modeChanged", function(mode, arenaName, team) {
    // Quietly stop local race HUD/markers when entering a PvP mode.
    try {
        if (String(mode) !== "free") {
            serverRaceActive = false;
            raceRemoveBlip();
        }
    } catch (e) {}

    // VC/SA story mission cleanup, if applicable.
    try {
        // no story mission launcher in scripted GTA IV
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

addNetworkHandler("ivmode:showScore", function(text) {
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

    triggerNetworkEvent("ivmode:requestScore");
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

const vspBaseCategories = [
    {name:'SPORTS / SUPER',items:[{name:'Banshee',model:-1041692462},{name:'Comet',model:1063483177},{name:'Coquette',model:108773431},{name:'Feltzer',model:-1097828879},{name:'Infernus',model:418536135},{name:'Sultan RS',model:-295689028},{name:'Super GT',model:1821991593},{name:'Turismo',model:-1896659641}]},
    {name:'MUSCLE / COUPES',items:[{name:'Buccaneer',model:-682211828},{name:'Dukes',model:723973206},{name:'Faction',model:-2119578145},{name:'Fortune',model:627033353},{name:'Futo',model:2016857647},{name:'Peyote',model:1830407356},{name:'Ruiner',model:-227741703},{name:'Sabre',model:-449022887},{name:'Sabre 2',model:1264386590},{name:'Sabre GT',model:-1685021548},{name:'Sentinel',model:1349725314},{name:'Stallion',model:1923400478},{name:'Uranus',model:1534326199},{name:'Vigero',model:-825837129},{name:'Vigero 2',model:-1758379524},{name:'Virgo',model:-498054846},{name:'Voodoo',model:2006667053}]},
    {name:'SEDANS / CARS',items:[{name:'Admiral',model:1264341792},{name:'Blista',model:-344943009},{name:'Chavos',model:-67282078},{name:'Cognoscenti',model:-2030171296},{name:'DF8',model:162883121},{name:'Dilettante',model:-1130810103},{name:'Contender',model:-1971955454},{name:'Emperor',model:-685276541},{name:'Rusty Emperor',model:-1883002148},{name:'Esperanto',model:-276900515},{name:'Feroci',model:974744810},{name:'Airport Feroci',model:1026055242},{name:'Hakumai',model:-341892653},{name:'Ingot',model:-1289722222},{name:'Intruder',model:886934177},{name:'Lokus',model:-37030056},{name:'Manana',model:-2124201592},{name:'Marbella',model:1304597482},{name:'Merit',model:-1260881538},{name:'Oracle',model:1348744438},{name:'Perennial',model:-2077743597},{name:'Airport Perennial',model:-1590284256},{name:'Pinnacle',model:131140572},{name:'PMP-600',model:1376298265},{name:'Premier',model:-1883869285},{name:'Presidente',model:-1962071130},{name:'Primo',model:-1150599089},{name:'Schafter',model:-322343873},{name:'Solair',model:1344573448},{name:'Stratum',model:1723137093},{name:'Sultan',model:970598228},{name:'Vincent',model:-583281407},{name:'Washington',model:1777363799},{name:'Willard',model:1937616578}]},
    {name:'SUV / 4X4',items:[{name:'Cavalcade',model:2006918058},{name:'Habanero',model:884422927},{name:'Huntley',model:486987393},{name:'Landstalker',model:1269098716},{name:'Patriot',model:-808457413},{name:'Rancher',model:1390084576},{name:'Rebla',model:83136452}]},
    {name:'BIKES',items:[{name:'Bobber',model:-1830458836},{name:'Faggio',model:-1842748181},{name:'Hellfury',model:584879743},{name:'NRG-900',model:1203311498},{name:'PCJ-600',model:-909201658},{name:'Sanchez',model:788045382},{name:'Zombie',model:-570033273}]},
    {name:'VANS / TRUCKS',items:[{name:'Benson',model:2053223216},{name:'Biff',model:850991848},{name:'Bobcat',model:1075851868},{name:'Boxville',model:-1987130134},{name:'Burrito',model:-1346687836},{name:'Burrito 2',model:-907477130},{name:'Flatbed',model:1353720154},{name:'FXT',model:675415136},{name:'Minivan',model:-310465116},{name:'Moonbeam',model:525509695},{name:'Mule',model:904750859},{name:'Packer',model:569305213},{name:'Phantom',model:-2137348917},{name:'Pony',model:-119658072},{name:'Speedo',model:-810318068},{name:'Steed',model:1677715180},{name:'Trashmaster',model:1917016601},{name:'Yankee',model:-1099960214}]},
    {name:'EMERGENCY',items:[{name:'Ambulance',model:1171614426},{name:'FIB Car',model:1127131465},{name:'Firetruck',model:1938952078},{name:'NOOSE Patrol Car',model:148777611},{name:'NOOSE Stockade',model:1911513875},{name:'Police Cruiser',model:2046537925},{name:'Police Patrol',model:-1627000575},{name:'Police Patriot',model:-350085182},{name:'Police Stockade',model:-1900572838},{name:'Stockade',model:1747439474},{name:'Romero',model:627094268}]},
    {name:'PUBLIC / SERVICE',items:[{name:'Airtug',model:1560980623},{name:'Ripley',model:-845979911},{name:'Bus',model:-713569950},{name:'Cabby',model:1884962369},{name:'Forklift',model:1491375716},{name:'Mr. Tasty',model:583100975},{name:"Roman's Taxi",model:-1932515764},{name:'Stretch',model:-1961627517},{name:'Taxi',model:-956048545},{name:'Taxi 2',model:1208856469}]},
    {name:'BOATS',items:[{name:'Dinghy',model:1033245328},{name:'Jetmax',model:861409633},{name:'Marquis',model:-1043459709},{name:'Predator',model:-488123221},{name:'Reefer',model:1759673526},{name:'Squalo',model:400514754},{name:'Tuga',model:1064455782},{name:'Tropic',model:290013743}]},
    {name:'HELICOPTERS',items:[{name:'Annihilator',model:837858166},{name:'Maverick',model:-1660661558},{name:'Police Maverick',model:353883353},{name:'Tour Maverick',model:2027357303}]}
];

const vspTLADCategories = [{name:'TLAD CARS / VANS',items:[{name:"Gang Burrito",model:-1745203402},{name:"Slamvan",model:729783779},{name:"Towtruck",model:-1323100960},{name:"Packer 2",model:207497487},{name:"Prison Bus",model:-2007026063},{name:"Yankee 2",model:-1898120560},{name:"Rhapsody",model:841808271},{name:"Regina",model:-14495224},{name:"Tampa",model:972671128}]},{name:'TLAD BIKES',items:[{name:"Angel",model:-571009320},{name:"Bati 800",model:-114291515},{name:"Bati Custom",model:-891462355},{name:"Daemon",model:2006142190},{name:"Diabolus",model:-408052231},{name:"Double T",model:-1670998136},{name:"Double T Custom",model:-1759858085},{name:"Hakuchou",model:1265391242},{name:"Hakuchou Custom",model:-255678177},{name:"Hexer",model:301427732},{name:"Innovation",model:-159126838},{name:"Lycan",model:802082487},{name:"Nightblade",model:-1606187161},{name:"Revenant",model:-359167535},{name:"Wayfarer",model:-77769032},{name:"Wolfsbane",model:-618617997}]}];
const vspTBoGTCategories = [{name:'TBOGT CARS / SPECIAL',items:[{name:"Slamvan",model:729783779},{name:"Caddy",model:1147287684},{name:"APC",model:562680400},{name:"Super Diamond",model:1123216662},{name:"Super Drop Diamond",model:1638119866},{name:"Serrano",model:1337041428},{name:"Serrano Custom",model:1051281622},{name:"Buffalo",model:-304802106},{name:"Airport Van",model:-283209848},{name:"Schafter 2",model:-1255452397},{name:"Schafter 3",model:-1485523546},{name:"Bullet GT",model:-1696146015},{name:"Tampa",model:972671128},{name:"Cavalcade 2",model:-789894171},{name:"F620",model:-591610296},{name:"Stretch E",model:-114627507},{name:"Police Stinger",model:1912215274},{name:"Police Buffalo",model:-1973172295}]},{name:'TBOGT BIKES',items:[{name:"Police Bike",model:-34623805},{name:"Hexer",model:301427732},{name:"Faggio Classic",model:55628203},{name:"Bati Custom",model:-891462355},{name:"Vader",model:-140902153},{name:"Akuma",model:1672195559},{name:"Hakuchou",model:1265391242},{name:"Double T",model:-1670998136}]},{name:'TBOGT AIR / BOATS',items:[{name:"Buzzard",model:788747387},{name:"Swift",model:-339587598},{name:"Skylift",model:1044954915},{name:"Smuggler",model:944930284},{name:"Floater",model:-1731432653},{name:"Blade",model:-1205801634}]}];

let vspCategories = vspBaseCategories.slice();

function vspEpisodeId() {
    try {
        let ep = Number(gta.ivEpisode);
        if (ep === 1 || ep === 2) return ep;
    } catch (e) {}
    return 0;
}

function vspEpisodeLabel() {
    let ep = vspEpisodeId();
    if (ep === 1) return 'TLAD / JOHNNY';
    if (ep === 2) return 'TBOGT / LUIS';
    return 'GTA IV / NIKO';
}

function vspRefreshCategories() {
    let ep = vspEpisodeId();
    vspCategories = vspBaseCategories.slice();

    if (ep === 1)
        vspCategories = vspCategories.concat(vspTLADCategories);
    else if (ep === 2)
        vspCategories = vspCategories.concat(vspTBoGTCategories);

    if (vspCategory >= vspCategories.length)
        vspCategory = 0;

    vspItem = 0;
}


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

    vspRefreshCategories();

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

    triggerNetworkEvent("ivvsp:spawn", item.model);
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

addNetworkHandler("ivvsp:toggle", function() {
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
        "GTA IV VEHICLE SPAWNER - " + vspEpisodeLabel(),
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
        "Base GTA IV + vehicles from your selected episode     CLICK / ENTER = spawn",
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

// ============================================================
// GTA IV SANDBOX POPULATION
// Force local SP-style traffic and pedestrians in custom-sync sandbox.
// ============================================================

let ivPopulationBoots = 0;

function ivEnablePopulation() {
    let ok = [];

    try {
        gta.setTrafficEnabled(true);
        ok.push("traffic");
    } catch (e) {}

    try {
        gta.setCiviliansEnabled(true);
        ok.push("peds");
    } catch (e) {}

    try {
        gta.trafficDensity = 1.0;
    } catch (e) {}

    try {
        natives.setCarDensityMultiplier(1.0);
    } catch (e) {}

    try {
        natives.setRandomCarDensityMultiplier(1.0);
    } catch (e) {}

    try {
        natives.setParkedCarDensityMultiplier(1.0);
    } catch (e) {}

    try {
        natives.setPedDensityMultiplier(1.0);
    } catch (e) {}

    try {
        natives.setScenarioPedDensityMultiplier(1.0, 1.0);
    } catch (e) {}

    try {
        natives.setCreateRandomCops(true);
    } catch (e) {}

    try {
        natives.allowEmergencyServices(true);
    } catch (e) {}

    try {
        natives.setAllCarGeneratorsBackToActive();
    } catch (e) {}

    try {
        natives.forceGenerateParkedCarsTooCloseToOthers(true);
    } catch (e) {}

    try {
        natives.forcePopulationInit();
    } catch (e) {}

    try {
        natives.populateNow();
    } catch (e) {}

    ivPopulationBoots++;

}

// Run several times because GTA IV population systems may not be ready
// immediately when the resource script first executes.
setTimeout(function() { ivEnablePopulation(); }, 1200);
setTimeout(function() { ivEnablePopulation(); }, 3500);
setTimeout(function() { ivEnablePopulation(); }, 7000);
setTimeout(function() { ivEnablePopulation(); }, 12000);





// Ensure a newly connected client starts at daytime too.
addNetworkHandler("ivworld:setDayStart", function() {
    try {
        gta.time.hour = 12;
        gta.time.minute = 0;
        gta.time.second = 0;
    } catch (e) {}
});


addEventHandler("OnResourceStop", function(event) {
    ivForkliftDestroyLocal();
    try { ivSpawnerDestroyLocal(); } catch (e) {}
});

// GTA IV Free Roam: only the local client reports its own death.
let spLife=0,spArmed=false,spReported=false,spDuel=false,spLast=0,spAfter=0,spErr="";
function spError(e) {
    if(String(e)!==spErr){spErr=String(e);message("[SP-IV] "+spErr,COLOUR_RED);}
}
addNetworkHandler("spiv:life",function(n,duel){
    spLife=n;spSeq=0;spArmed=false;spReported=false;spDuel=duel;spAfter=sdl.ticks;
});
addNetworkHandler("spiv:duel",function(on){spDuel=on;});
function spDead(p){
    if(typeof natives.isCharDead==="function" && natives.isCharDead(p)) return true;
    if(typeof natives.getCharHealth==="function") return natives.getCharHealth(p)===0;
    return p.health===0;
}
function spReport(){
    if(!spLife || !spArmed || spReported) return;
    triggerNetworkEvent("spiv:dead",spLife);
    spReported=true;
}
let spSeq=0;
function spArmour(p) {
    const n=typeof natives.getCharArmour==="function"?natives.getCharArmour(p):p.armour;
    return typeof n==="number" && isFinite(n)?Math.max(0,Math.floor(n)):0;
}
addNetworkHandler("spiv:impact",function(n,seq){
    if(n!==spLife || !spDuel || !spArmed || spReported){return;}
    if(!(seq>spSeq)) return;
    spSeq=seq;
    try {
        const p=localClient.player;
        if(!p || spDead(p)){return;}
        const hp=natives.getCharHealth(p), armour=spArmour(p);
        if(!isFinite(hp) || hp<=0) return;
        let remaining=25;
        if(armour>0){
            try {p.armour=Math.max(0,armour-25);}catch(ignore){}
            const absorbed=Math.max(0,armour-spArmour(p));
            remaining=Math.max(0,25-absorbed);
            if(!absorbed){
                // If armour is read-only let IV resolve the whole hit once.
                natives.damageChar(p,25,true);
                remaining=0;
            }
        }
        if(remaining>0){
            natives.setCharHealth(p,Math.max(0,Math.floor(hp-remaining)));
        }
        if(spDead(p)){spReport();return;}

    }catch(e){spError(e);}
});
addEventHandler("OnProcess",function(){
    const now=sdl.ticks;
    if(!spLife || ((now-spLast)>>>0)<75 || ((now-spAfter)>>>0)<450) return;
    spLast=now;
    try {
        const p=localClient.player;
        if(!p) return;
        if(spDead(p)){spReport();return;}
        spArmed=true;
        if(!spDuel || spReported) return;
        const list=getClients();
        for(let i=0;i<list.length;i++){
            const t=list[i];
            if(!t || t.index===localClient.index || !t.player) continue;
            try {
                if(!natives.hasCharBeenDamagedByChar(t.player,p,false)) continue;
                natives.clearCharLastDamageEntity(t.player);
                triggerNetworkEvent("spiv:hit",spLife,t.index);
            }catch(e){spError(e);}
        }
    }catch(e){spError(e);}
});
addEventHandler("OnPedWasted",function(event,ped){
    if(ped && ped===localClient.player) spReport();
});
