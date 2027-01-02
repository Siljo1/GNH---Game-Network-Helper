"use strict";

// GTA III Co-op Missions.
// Population is intentionally left to GTAC's normal GTA III traffic/civilian system,
// exactly like gta3_freeroam. No custom ambient entities are spawned here.

const MIN_MISSION = 1;
const MAX_MISSION = 79;

function spawnMissionPlayer(client) {
    if (server.game !== GAME_GTA_III) return;
    spawnPlayer(client, [-362.94, 239.359, 60.654], 0, 0);
    fadeCamera(client, true);
}

function showHelp(client) {
    messageClient("=== GTA III CO-OP MISSIONS - EXPERIMENTAL ===", client, COLOUR_YELLOW);
    messageClient("Prepared for a future GTAC fix; current builds may crash on mission start.", client, COLOUR_RED);
    messageClient("/mission <ID> - start mission for everyone", client, COLOUR_GREEN);
    messageClient("/missionlist - mission ID info", client, COLOUR_GREEN);
    messageClient("/cancelmission - cancel mission for everyone", client, COLOUR_GREEN);
    messageClient("/respawn - respawn yourself", client, COLOUR_GREEN);
    messageClient("/help - show this help", client, COLOUR_GREEN);
}

addEventHandler("OnPlayerJoined", (event, client) => {
    spawnMissionPlayer(client);


    messageClient("www.siljo-planet.net - GTA III Missions (EXPERIMENTAL)", client, COLOUR_GREEN);
    messageClient("Current GTAC builds may crash when starting story missions.", client, COLOUR_RED);
    messageClient("Type /help", client, COLOUR_YELLOW);
});

addCommandHandler("help", (cmd, args, client) => {
    showHelp(client);
});

addCommandHandler("mission", (cmd, args, client) => {
    const id = parseInt(args, 10);

    if (isNaN(id)) {
        messageClient("Usage: /mission <1-79>  Example: /mission 19", client, COLOUR_YELLOW);
        return;
    }

    if (id < MIN_MISSION || id > MAX_MISSION) {
        messageClient("Mission ID must be between 1 and 79.", client, COLOUR_RED);
        return;
    }

    message(client.player.name + " started GTA III mission " + id + " for everyone.", COLOUR_GREEN);
    triggerNetworkEvent("coop:startMission", null, id);
});

addCommandHandler("cancelmission", (cmd, args, client) => {
    message(client.player.name + " cancelled the current mission for everyone.", COLOUR_YELLOW);
    triggerNetworkEvent("coop:cancelMission", null);
});

addCommandHandler("missionlist", (cmd, args, client) => {
    messageClient("GTA III mission IDs are 1-79.", client, COLOUR_YELLOW);
    messageClient("Story missions begin around ID 19.", client, COLOUR_GREEN);
    messageClient("Try /mission 19 to begin testing.", client, COLOUR_GREEN);
});

addCommandHandler("respawn", (cmd, args, client) => {
    spCancel(client);
    spawnMissionPlayer(client);
    messageClient("Respawned.", client, COLOUR_GREEN);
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
            
            spawnMissionPlayer(client);
        } catch (e) {
            console.log("[AutoRespawn] " + e);
        }
    }, 2000);
}
// End automatic non-PvP respawn.

addEventHandler("OnPedWasted", function(event, wastedPed) {
    const victim = spVictim(wastedPed);
    if (victim) spQueue(victim, wastedPed);
});
