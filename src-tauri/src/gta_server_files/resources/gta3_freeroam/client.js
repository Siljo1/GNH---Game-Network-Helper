"use strict";

// www.siljo-planet.net GTA III Free Roam v12
// Dynamic races: checkpoints are snapped to GTA III car nodes.
// Race works from Portland, Staunton or Shoreside.
// Uses lucasFont HUD (no unsupported natives text API).

let savedPosition = null;

// Keep the normal GTA III wanted/police world active in Free Roam too.
// The server config sets maximumwantedlevel=6; these are an extra client guard.
try { natives.SET_MAX_WANTED_LEVEL(6); } catch (e) {}
try { natives.SET_WANTED_MULTIPLIER(1.0); } catch (e) {}

let uiFont = null;
let uiFontSmall = null;
let uiFontTitle = null;

let panelVisible = false;
let panelTitle = "";
let panelText = "";
let panelOpenedAt = 0;

let raceActive = false;
let raceIndex = 0;
let raceStartTime = 0;
let racePoints = [];
let raceInitializing = false;
let raceInitPosition = null;
let racePreviousPoint = null;
let raceDirectionX = 0.0;
let raceDirectionY = 1.0;
let raceTotalCheckpoints = 10;
let raceRecovering = false;
let raceRecoveryStart = null;
let raceContinueCapture = false;
let raceContinueStart = null;

let raceBlip = null;
let raceMarkerObject = null;

let routeRecording = false;
let recordedRoute = [];
let recordLastPoint = null;

let recordedRaceActive = false;
let recordedRaceIndex = 0;
let recordedRaceCount = 0;
let recordedRaceStartTime = 0;
let playbackRoute = [];
let playbackLabel = "Recorded race";



function cleanLocalRaceToken(value) {
    let s = String(value || "").toLowerCase();
    s = s.replace(/[^a-z0-9]+/g, "_");
    s = s.replace(/^_+|_+$/g, "");
    return s || "player";
}

function getCurrentRacePosition() {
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

function addRecordedPoint(force) {
    if (!routeRecording)
        return;

    let p = getCurrentRacePosition();
    if (!p)
        return;

    if (!recordLastPoint || force || dist3(p, recordLastPoint) >= 100.0) {
        recordedRoute.push(new Vec3(p.x, p.y, p.z));
        recordLastPoint = new Vec3(p.x, p.y, p.z);

        message(
            "Race route point " + recordedRoute.length + " saved.",
            COLOUR_GREEN
        );
    }
}

function stopAllRaceModes() {
    raceActive = false;
    raceInitializing = false;
    raceRecovering = false;
    raceContinueCapture = false;
    recordedRaceActive = false;
    removeRaceMarker();
}

function startRacePlayback(route, count, label) {
    let requested = parseInt(count, 10);
    if (isNaN(requested)) requested = route.length;
    if (requested > route.length) requested = route.length;

    if (!route || route.length < 2 || requested < 2) {
        message("Race route does not contain enough checkpoints.", COLOUR_RED);
        return;
    }

    stopAllRaceModes();

    playbackRoute = route.slice(0, requested);
    playbackLabel = label || "Recorded race";
    recordedRaceCount = playbackRoute.length;
    recordedRaceIndex = 0;
    recordedRaceStartTime = sdl.ticks;
    recordedRaceActive = true;
    panelVisible = false;

    setRaceMarkerFromPoint(playbackRoute[0]);

    message(
        playbackLabel + " started: " + recordedRaceCount + " checkpoints.",
        COLOUR_GREEN
    );
}

function startRecordedRace(count) {
    let requested = parseInt(count, 10);
    if (isNaN(requested)) requested = 10;

    if (recordedRoute.length < requested) {
        message(
            "Recorded route has " + recordedRoute.length +
            " checkpoints; /race" + (requested === 10 ? "" : requested) +
            " needs " + requested + ".",
            COLOUR_RED
        );
        message(
            "Use /racerecord, drive the route, then /racestop.",
            COLOUR_YELLOW
        );
        return;
    }

    startRacePlayback(recordedRoute, requested, "Local recorded race");
}

function setRaceMarkerFromPoint(p) {
    removeRaceMarker();

    if (!p)
        return;

    try {
        raceMarkerObject = gta.createObject(
            1361,
            new Vec3(p.x, p.y, p.z + 0.25)
        );

        raceBlip = gta.createBlipAttachedTo(
            raceMarkerObject,
            0,
            3,
            4,
            true,
            true
        );
    } catch (e) {
        removeRaceMarker();

        try {
            raceBlip = gta.createBlip(p, 0, 3, 4);
        } catch (e2) {
            message("Checkpoint marker error: " + e2, COLOUR_RED);
        }
    }
}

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
    if (!uiFont) makeFonts();
});

function dist3(a,b) {
    let dx=a.x-b.x, dy=a.y-b.y, dz=a.z-b.z;
    return Math.sqrt(dx*dx+dy*dy+dz*dz);
}

function setPanel(title, text) {
    panelTitle = String(title);
    panelText = String(text);
    panelVisible = true;
    panelOpenedAt = sdl.ticks;
}

addNetworkHandler("freeroam:panel", function(title, text) {
    setPanel(title, text);
});

addNetworkHandler("freeroam:toggleHelp", function() {
    if (panelVisible) {
        panelVisible = false;
    } else {
        triggerNetworkEvent("freeroam:requestHelp");
    }
});

function renderCentered(font, text, y, colour) {
    if (!font) return;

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

function drawPanel() {
    if (!panelVisible) return;

    if ((sdl.ticks - panelOpenedAt) > 30000) {
        panelVisible = false;
        return;
    }

    if (!uiFont || !uiFontTitle || !uiFontSmall) {
        if (!makeFonts()) {
            panelVisible = false;
            return;
        }
    }

    try {
        let startY = Math.max(80, gta.height * 0.17);

        renderCentered(uiFontTitle, panelTitle, startY, COLOUR_YELLOW);

        let y = startY + 42;
        let lines = panelText.split("\n");

        for (let i = 0; i < lines.length && i < 17; i++) {
            renderCentered(uiFont, lines[i], y, COLOUR_WHITE);
            y += 28;
        }

        renderCentered(uiFontSmall, "F1 to close", y + 12, COLOUR_WHITE);
    }
    catch(e) {
        panelVisible = false;
        message("Font HUD error: " + e, COLOUR_RED);
    }
}

function removeRaceMarker() {
    if (raceBlip) {
        try { destroyElement(raceBlip); } catch (e) {}
        raceBlip = null;
    }

    if (raceMarkerObject) {
        try { destroyElement(raceMarkerObject); } catch (e) {}
        raceMarkerObject = null;
    }
}

function setRaceMarker(index) {
    removeRaceMarker();

    if (index < 0 || index >= racePoints.length)
        return;

    let p = racePoints[index];

    try {
        // Small local GTA III "icon" object. It exists only on this client and
        // gives createBlipAttachedTo an element to attach its world marker to.
        raceMarkerObject = gta.createObject(
            1361,
            new Vec3(p.x, p.y, p.z + 0.25)
        );

        // Radar blip + visible in-world marker.
        // icon=0, size=3, colour=yellow(4), blip=true, marker=true
        raceBlip = gta.createBlipAttachedTo(
            raceMarkerObject,
            0,
            3,
            4,
            true,
            true
        );
    }
    catch(e) {
        removeRaceMarker();

        // Fallback: radar-only absolute blip.
        try {
            raceBlip = gta.createBlip(p, 0, 3, 4);
            message("3D checkpoint marker unavailable; radar marker enabled.", COLOUR_YELLOW);
        } catch (e2) {
            message("Checkpoint marker error: " + e2, COLOUR_RED);
        }
    }
}

function getCarNodeNear(probe) {
    try {
        let node = natives.GET_CLOSEST_CAR_NODE(probe);

        if (node &&
            typeof node.x === "number" &&
            typeof node.y === "number" &&
            typeof node.z === "number" &&
            isFinite(node.x) &&
            isFinite(node.y) &&
            isFinite(node.z)) {
            return new Vec3(node.x, node.y, node.z + 0.8);
        }
    } catch(e) {}

    return null;
}

function findForwardRoadNode(from, dirX, dirY) {
    // Multi-level-road protection:
    // use the player's ACTUAL current Z as the road-layer reference.
    // This prevents tunnel <-> bridge jumps where XY is close but Z is wrong.

    const distances = [120, 150, 180, 220];
    const angleSets = [
        [0.0, -Math.PI/12.0, Math.PI/12.0, -Math.PI/6.0, Math.PI/6.0],
        [0.0, -Math.PI/6.0, Math.PI/6.0, -Math.PI/4.0, Math.PI/4.0],
        [0.0, -Math.PI/4.0, Math.PI/4.0, -Math.PI/3.0, Math.PI/3.0]
    ];

    let playerZ = from.z;
    try {
        if (localClient.player && localClient.player.vehicle)
            playerZ = localClient.player.vehicle.position.z;
        else if (localClient.player)
            playerZ = localClient.player.position.z;
    } catch (e) {}

    function searchStage(stage) {
        let best = null;
        let bestScore = -999999.0;
        let angles = angleSets[stage];

        for (let d = 0; d < distances.length; d++) {
            for (let a = 0; a < angles.length; a++) {
                let c = Math.cos(angles[a]);
                let s = Math.sin(angles[a]);

                let vx = dirX * c - dirY * s;
                let vy = dirX * s + dirY * c;

                let probe = new Vec3(
                    from.x + vx * distances[d],
                    from.y + vy * distances[d],
                    playerZ
                );

                let node = getCarNodeNear(probe);
                if (!node) continue;

                let dx = node.x - from.x;
                let dy = node.y - from.y;
                let len2D = Math.sqrt(dx*dx + dy*dy);

                if (len2D < 70.0 || len2D > 280.0)
                    continue;

                let layerDiff = Math.abs(node.z - playerZ);

                // HARD road-layer filter.
                // Stage 0/1 stay very close to the player's current vertical level.
                // Stage 2 allows a little more only for normal ramps/hills.
                let maxLayerDiff = (stage < 2) ? 4.5 : 7.0;

                if (layerDiff > maxLayerDiff)
                    continue;

                let nx = dx / len2D;
                let ny = dy / len2D;

                let forward = nx * dirX + ny * dirY;
                let lateral = Math.abs(dx * dirY - dy * dirX);

                if (stage === 0) {
                    if (forward < 0.70) continue;
                    if (lateral > 55.0) continue;
                } else if (stage === 1) {
                    if (forward < 0.45) continue;
                    if (lateral > 100.0) continue;
                } else {
                    if (forward < 0.15) continue;
                    if (lateral > 150.0) continue;
                }

                let score =
                    forward * 320.0
                    - Math.abs(len2D - 165.0)
                    - lateral * (stage === 0 ? 2.4 : (stage === 1 ? 1.2 : 0.6))
                    - Math.abs(angles[a]) * (stage === 0 ? 50.0 : 25.0)
                    - layerDiff * 35.0;

                if (score > bestScore) {
                    best = node;
                    bestScore = score;
                }
            }
        }

        return best;
    }

    let node = searchStage(0);
    if (node) return node;

    node = searchStage(1);
    if (node) return node;

    return searchStage(2);
}

function beginRaceDirectionCapture() {
    raceActive = false;
    raceInitializing = true;
    raceIndex = 0;
    racePoints = [];
    raceInitPosition = new Vec3(
        localClient.player.position.x,
        localClient.player.position.y,
        localClient.player.position.z
    );
    racePreviousPoint = raceInitPosition;
    removeRaceMarker();

    message(
        "Race ready (" + raceTotalCheckpoints + " CP): drive straight forward about 20m to set the route direction.",
        COLOUR_YELLOW
    );
}

function tryInitializeRace() {
    if (!raceInitializing || !localClient.player || !raceInitPosition)
        return;

    let p = localClient.player.position;
    let dx = p.x - raceInitPosition.x;
    let dy = p.y - raceInitPosition.y;
    let moved = Math.sqrt(dx*dx + dy*dy);

    if (moved < 20.0)
        return;

    raceDirectionX = dx / moved;
    raceDirectionY = dy / moved;

    let next = findForwardRoadNode(p, raceDirectionX, raceDirectionY);

    if (!next) {
        // Keep capturing direction; user can keep driving a little farther.
        raceInitPosition = new Vec3(p.x, p.y, p.z);
        message(
            "No clean road checkpoint yet - keep driving forward a little.",
            COLOUR_YELLOW
        );
        return;
    }

    raceInitializing = false;
    raceActive = true;
    raceStartTime = sdl.ticks;
    raceIndex = 0;
    racePoints = [next];
    racePreviousPoint = new Vec3(p.x, p.y, p.z);

    setRaceMarker(0);

    message(
        "Street Race started! Follow the marker.",
        COLOUR_GREEN
    );
}

function advanceRaceCheckpoint() {
    let reached = racePoints[raceIndex];
    racePreviousPoint = reached;
    raceIndex++;

    if (raceIndex >= raceTotalCheckpoints) {
        raceActive = false;
        raceContinueCapture = false;
        removeRaceMarker();

        let elapsed = (sdl.ticks - raceStartTime) / 1000.0;

        message(
            "Race finished in " + elapsed.toFixed(2) + " seconds!",
            COLOUR_GREEN
        );
        return;
    }

    // Do not predict 20-100 checkpoints ahead from generated node direction.
    // Capture the player's actual travel direction after every checkpoint.
    raceActive = false;
    raceContinueCapture = true;

    let p = localClient.player.position;
    raceContinueStart = new Vec3(p.x, p.y, p.z);

    removeRaceMarker();

    message(
        "Checkpoint " + raceIndex + "/" + raceTotalCheckpoints +
        " - keep driving forward.",
        COLOUR_YELLOW
    );
}


function beginRaceRecovery() {
    raceRecovering = true;
    raceActive = false;
    raceRecoveryStart = new Vec3(
        localClient.player.position.x,
        localClient.player.position.y,
        localClient.player.position.z
    );

    removeRaceMarker();

    message(
        "No road node ahead - keep driving forward and the race will continue.",
        COLOUR_YELLOW
    );
}

function tryRaceRecovery() {
    if (!raceRecovering || !localClient.player || !raceRecoveryStart)
        return;

    let p = localClient.player.position;
    let dx = p.x - raceRecoveryStart.x;
    let dy = p.y - raceRecoveryStart.y;
    let moved = Math.sqrt(dx*dx + dy*dy);

    if (moved < 18.0)
        return;

    let dirX = dx / moved;
    let dirY = dy / moved;

    let next = findForwardRoadNode(p, dirX, dirY);

    if (!next) {
        // Reset capture point and keep waiting instead of ending the race.
        raceRecoveryStart = new Vec3(p.x, p.y, p.z);
        return;
    }

    raceDirectionX = dirX;
    raceDirectionY = dirY;
    racePreviousPoint = new Vec3(p.x, p.y, p.z);

    // Ensure the next slot is available at the current raceIndex.
    if (racePoints.length > raceIndex)
        racePoints[raceIndex] = next;
    else
        racePoints.push(next);

    raceRecovering = false;
    raceActive = true;

    setRaceMarker(raceIndex);

    message(
        "Race route recovered - continue to checkpoint " + (raceIndex + 1) + ".",
        COLOUR_GREEN
    );
}


function tryRaceContinuation() {
    if (!raceContinueCapture || !localClient.player || !raceContinueStart)
        return;

    let p = localClient.player.position;

    let dx = p.x - raceContinueStart.x;
    let dy = p.y - raceContinueStart.y;
    let moved = Math.sqrt(dx*dx + dy*dy);

    // Short real-world movement sample gives us the actual road direction.
    if (moved < 12.0)
        return;

    let dirX = dx / moved;
    let dirY = dy / moved;

    let next = findForwardRoadNode(p, dirX, dirY);

    if (!next) {
        // Move the capture window forward and keep trying, rather than
        // ending or jumping to a random parallel road.
        raceContinueStart = new Vec3(p.x, p.y, p.z);
        return;
    }

    raceDirectionX = dirX;
    raceDirectionY = dirY;
    racePreviousPoint = new Vec3(p.x, p.y, p.z);

    if (racePoints.length > raceIndex)
        racePoints[raceIndex] = next;
    else
        racePoints.push(next);

    raceContinueCapture = false;
    raceActive = true;

    setRaceMarker(raceIndex);

    message(
        "Next checkpoint locked: " + (raceIndex + 1) +
        "/" + raceTotalCheckpoints,
        COLOUR_GREEN
    );
}

addEventHandler("OnDrawnHUD", function(event) {
    drawPanel();

    if (routeRecording) {
        addRecordedPoint(false);

        if (uiFont && uiFontTitle) {
            renderCentered(
                uiFontTitle,
                "RECORDING RACE ROUTE",
                35,
                COLOUR_YELLOW
            );

            renderCentered(
                uiFont,
                recordedRoute.length + " points saved   /racestop to finish",
                72,
                COLOUR_WHITE
            );
        }
    }

    if (recordedRaceActive && localClient.player) {
        try {
            let target = playbackRoute[recordedRaceIndex];
            let elapsed = (sdl.ticks - recordedRaceStartTime) / 1000.0;
            let metres = dist3(localClient.player.position, target);

            if (uiFont && uiFontTitle) {
                renderCentered(
                    uiFontTitle,
                    "RECORDED STREET RACE",
                    35,
                    COLOUR_YELLOW
                );

                renderCentered(
                    uiFont,
                    "CP " + (recordedRaceIndex + 1) + "/" + recordedRaceCount +
                    "   " + Math.round(metres) + "m   " +
                    elapsed.toFixed(1) + "s",
                    72,
                    COLOUR_WHITE
                );
            }

            if (metres < 18.0) {
                recordedRaceIndex++;

                if (recordedRaceIndex >= recordedRaceCount) {
                    recordedRaceActive = false;
                    removeRaceMarker();

                    message(
                        "Race finished in " + elapsed.toFixed(2) + " seconds!",
                        COLOUR_GREEN
                    );
                } else {
                    setRaceMarkerFromPoint(playbackRoute[recordedRaceIndex]);
                }
            }
        } catch (e) {
            recordedRaceActive = false;
            removeRaceMarker();
            message("Recorded race error: " + e, COLOUR_RED);
        }
    }

    tryRaceContinuation();

    tryRaceRecovery();

    if (raceInitializing) {
        tryInitializeRace();

        if (uiFont && uiFontTitle) {
            renderCentered(
                uiFontTitle,
                "STREET RACE",
                35,
                COLOUR_YELLOW
            );
            renderCentered(
                uiFont,
                "Drive forward to set route direction...",
                72,
                COLOUR_WHITE
            );
        }
    }


    if (raceContinueCapture && uiFont && uiFontTitle) {
        renderCentered(
            uiFontTitle,
            "STREET RACE",
            35,
            COLOUR_YELLOW
        );

        renderCentered(
            uiFont,
            "CP " + raceIndex + "/" + raceTotalCheckpoints +
            "   keep driving forward...",
            72,
            COLOUR_WHITE
        );
    }

    if (raceActive && localClient.player && raceIndex < racePoints.length) {
        try {
            if (!uiFont || !uiFontTitle) {
                if (!makeFonts()) {
                    raceActive = false;
                    removeRaceMarker();
                    return;
                }
            }

            let target = racePoints[raceIndex];
            let elapsed = (sdl.ticks - raceStartTime) / 1000.0;
            let metres = dist3(localClient.player.position, target);

            renderCentered(
                uiFontTitle,
                "STREET RACE",
                35,
                COLOUR_YELLOW
            );

            renderCentered(
                uiFont,
                "CP " + (raceIndex + 1) + "/" + raceTotalCheckpoints +
                "   " + Math.round(metres) + "m   " +
                elapsed.toFixed(1) + "s",
                72,
                COLOUR_WHITE
            );

            if (metres < 18.0) {
                advanceRaceCheckpoint();
            }
        }
        catch(e) {
            raceActive = false;
            raceInitializing = false;
            removeRaceMarker();
            message("Race HUD error: " + e, COLOUR_RED);
        }
    }
});


addNetworkHandler("freeroam:requestRouteUpload", function(requestedName) {
    if (routeRecording) {
        message("Stop recording first with /racestop.", COLOUR_YELLOW);
        return;
    }

    if (!recordedRoute || recordedRoute.length < 2) {
        message("No route to save. Use /racerecord first.", COLOUR_RED);
        return;
    }

    let points = [];
    for (let i = 0; i < recordedRoute.length; i++) {
        points.push([
            recordedRoute[i].x,
            recordedRoute[i].y,
            recordedRoute[i].z
        ]);
    }

    try {
        triggerNetworkEvent(
            "freeroam:saveRouteUpload",
            String(requestedName || ""),
            JSON.stringify(points)
        );
    } catch (e) {
        message("Race upload failed: " + e, COLOUR_RED);
    }
});

addNetworkHandler("freeroam:serverRaceData", function(command, label, jsonPayload) {
    let raw = null;
    try { raw = JSON.parse(String(jsonPayload || "")); }
    catch (e) {
        message("Saved race data is invalid.", COLOUR_RED);
        return;
    }

    if (!Array.isArray(raw) || raw.length < 2) {
        message("Saved race has no checkpoints.", COLOUR_RED);
        return;
    }

    let route = [];
    for (let i = 0; i < raw.length; i++) {
        let p = raw[i];
        if (!Array.isArray(p) || p.length < 3) continue;
        route.push(new Vec3(Number(p[0]), Number(p[1]), Number(p[2])));
    }

    if (route.length < 2) {
        message("Saved race has invalid checkpoints.", COLOUR_RED);
        return;
    }

    startRacePlayback(route, route.length, String(label || command || "Saved race"));
});

addNetworkHandler("freeroam:recordStart", function() {
    stopAllRaceModes();

    recordedRoute = [];
    routeRecording = true;
    recordLastPoint = null;

    addRecordedPoint(true);

    message(
        "Race recording started. Drive your route; a point is saved about every 100m.",
        COLOUR_YELLOW
    );
});

addNetworkHandler("freeroam:recordStop", function() {
    if (!routeRecording) {
        message("Race recording is not active.", COLOUR_YELLOW);
        return;
    }

    addRecordedPoint(true);
    routeRecording = false;

    message(
        "Route recorded: " + recordedRoute.length + " checkpoints.",
        COLOUR_GREEN
    );
    message(
        "Save permanently with /racesave [name]. No name = /race" + cleanLocalRaceToken(localClient.name) + ".",
        COLOUR_YELLOW
    );
});

addNetworkHandler("freeroam:recordClear", function() {
    routeRecording = false;
    recordedRoute = [];
    recordLastPoint = null;
    recordedRaceActive = false;
    removeRaceMarker();

    message("Recorded race route cleared.", COLOUR_GREEN);
});

addNetworkHandler("freeroam:recordedRaceStart", function(count) {
    startRecordedRace(count);
});

addNetworkHandler("freeroam:raceStart", function(checkpoints) {
    if (!localClient.player)
        return;

    let requested = parseInt(checkpoints, 10);
    if (isNaN(requested)) requested = 10;
    if (requested < 5) requested = 5;
    if (requested > 100) requested = 100;
    raceTotalCheckpoints = requested;

    panelVisible = false;
    raceRecovering = false;
    raceRecoveryStart = null;
    raceContinueCapture = false;
    raceContinueStart = null;
    beginRaceDirectionCapture();
});

addNetworkHandler("freeroam:weapons", function(heavy) {
    if (!localClient.player) return;

    localClient.player.giveWeapon(2,150,true);
    localClient.player.giveWeapon(3,300,false);
    localClient.player.giveWeapon(4,80,false);
    localClient.player.giveWeapon(5,250,false);

    if (heavy) {
        localClient.player.giveWeapon(6,300,false);
        localClient.player.giveWeapon(7,50,false);
        localClient.player.giveWeapon(8,20,false);
        localClient.player.giveWeapon(11,25,false);
    }

    message("Weapon loadout request received.", COLOUR_GREEN);
});

addNetworkHandler("freeroam:teleport", function(x,y,z) {
    if (!localClient.player) return;

    try {
        if (localClient.player.vehicle)
            localClient.player.vehicle.position = new Vec3(x,y,z+1.0);
        else
            localClient.player.position = new Vec3(x,y,z);

        message("Teleported.", COLOUR_GREEN);
    } catch(e) {
        message("Teleport failed: " + e, COLOUR_RED);
    }
});

addNetworkHandler("freeroam:utility", function(action) {
    if (!localClient.player) return;

    try {
        if (action === "fix") {
            if (!localClient.player.vehicle)
                return message("You must be inside a vehicle.", COLOUR_YELLOW);

            localClient.player.vehicle.fix();
            return message("Vehicle repaired.", COLOUR_GREEN);
        }

        if (action === "flip") {
            if (!localClient.player.vehicle)
                return message("You must be inside a vehicle.", COLOUR_YELLOW);

            let v = localClient.player.vehicle;
            let p = v.position;
            v.position = new Vec3(p.x,p.y,p.z+1.0);

            return message("Vehicle lifted upright.", COLOUR_GREEN);
        }

        if (action === "heal") {
            localClient.player.health = localClient.player.maxHealth;
            return message("Health restored.", COLOUR_GREEN);
        }

        if (action === "armor") {
            localClient.player.armour = localClient.player.maxArmour;
            return message("Armour restored.", COLOUR_GREEN);
        }

        if (action === "wanted") {
            localClient.player.wantedLevel = 0;
            return message("Wanted level cleared.", COLOUR_GREEN);
        }

        if (action === "savepos") {
            let p = localClient.player.position;
            savedPosition = new Vec3(p.x,p.y,p.z);
            return message("Position saved. Use /back.", COLOUR_GREEN);
        }

        if (action === "back") {
            if (!savedPosition)
                return message(
                    "No saved position. Use /savepos first.",
                    COLOUR_YELLOW
                );

            if (localClient.player.vehicle)
                localClient.player.vehicle.position =
                    new Vec3(savedPosition.x,savedPosition.y,savedPosition.z+1.0);
            else
                localClient.player.position =
                    new Vec3(savedPosition.x,savedPosition.y,savedPosition.z);

            return message("Returned to saved position.", COLOUR_GREEN);
        }
    } catch(e) {
        message("Command failed: " + e, COLOUR_RED);
    }
});


// ============================================================
// F4 VEHICLE SPAWNER - PRETTY MENU
// ============================================================

const vspCategories = [
    {name:'SPORTS',items:[{name:'Stinger',model:92},{name:'Infernus',model:101},{name:'Cheetah',model:105},{name:'Banshee',model:119}]},
    {name:'CARS',items:[{name:'Landstalker',model:90},{name:'Idaho',model:91},{name:'Perennial',model:94},{name:'Sentinel',model:95},{name:'Patriot',model:96},{name:'Stretch',model:99},{name:'Manana',model:100},{name:'Corpse Manana',model:115},{name:'Blista',model:102},{name:'Esperanto',model:109},{name:'Kuruma',model:111},{name:'Bobcat',model:112},{name:'BF Injection',model:114},{name:'Stallion',model:129}]},
    {name:'VANS / TRUCKS',items:[{name:'Linerunner',model:93},{name:'Trashmaster',model:98},{name:'Pony',model:103},{name:'Mule',model:104},{name:'Moonbeam',model:108},{name:'Rumpo',model:130},{name:'Bellyup',model:132},{name:'Mr. Wongs',model:133},{name:'Panlantic',model:144},{name:'Flatbed',model:145},{name:'Yankee',model:146},{name:'Toyz Van',model:149}]},
    {name:'EMERGENCY',items:[{name:'Fire Truck',model:97},{name:'Ambulance',model:106},{name:'FBI Car',model:107},{name:'Police',model:116},{name:'Enforcer',model:117},{name:'Securicar',model:118},{name:'Rhino',model:122},{name:'Barracks',model:123}]},
    {name:'PUBLIC / TAXI',items:[{name:'Taxi',model:110},{name:'Mr. Whoopee',model:113},{name:'Bus',model:121},{name:'Coach',model:127},{name:'Cabbie',model:128},{name:'Borgnine Taxi',model:148}]},
    {name:'GANG',items:[{name:'Mafia Sentinel',model:134},{name:'Yardie Lobo',model:135},{name:'Yakuza Stinger',model:136},{name:'Diablo Stallion',model:137},{name:'Cartel Cruiser',model:138},{name:'Hoods Rumpo XL',model:139}]},
    {name:'BOATS',items:[{name:'Predator',model:120},{name:'Speeder',model:142},{name:'Reefer',model:143},{name:'Ghost',model:150}]},
    {name:'AIRCRAFT',items:[{name:'Dodo',model:126}]}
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

    triggerNetworkEvent("g3vsp:spawn", item.model);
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

addNetworkHandler("g3vsp:toggle", function() {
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
        "GTA III VEHICLE SPAWNER - 55 DRIVEABLE",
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
