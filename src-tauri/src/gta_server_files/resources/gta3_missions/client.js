"use strict";

// GTA III Co-op Missions client.
// Traffic/civilians are provided by GTAC. This helper only restores pieces of
// the single-player world state that direct gta.startMission() can leave inactive.

let coopMissionId = 0;
let missionGarageKickTimer = null;

// Known story missions that depend on one of GTA III's scripted garages.
// We ACTIVATE them so the original SCM mission can control the door/state.
// We only force OPEN where testing proved GTAC can leave that door stuck shut.
const missionGaragePlans = {
    // Don't Spank My Bitch Up: Portland Pay 'n' Spray + Luigi lockup.
    20: { activate: [4, 7], open: [4] },

    // Mike Lips Last Lunch: 8-Ball's Portland bomb shop.
    24: { activate: [3] },

    // Van Heist: Portland Harbor Securicar lock-up.
    26: { activate: [6] },

    // Dead Skunk In The Trunk: Harwood car crusher.
    28: { activate: [0] },

    // Salvatore's Called A Meeting: mansion garage/world door support.
    32: { activate: [5] },

    // I Scream, You Scream: Portland 8-Ball bomb shop.
    41: { activate: [3] },

    // Grand Theft Auto: Kenji's Newport lock-up.
    50: { activate: [13] },

    // Silence The Sneak: Witness Security House garage.
    54: { activate: [12] },

    // Gangcar Round-Up: Yardie lock-up in Newport.
    65: { activate: [19] },

    // Rigged To Blow: Hoods defusal garage in Saint Mark's.
    76: { activate: [24] },

    // Bullion Run: Pike Creek drop-off garage.
    77: { activate: [25] }
};

function clearMissionGarageHelper() {
    if (missionGarageKickTimer !== null) {
        clearTimeout(missionGarageKickTimer);
        missionGarageKickTimer = null;
    }
}

function ensurePoliceWorldState() {
    // server-gta3-missions.xml also sets maximumwantedlevel=6. These natives are
    // an extra client-side guard for direct SCM mission launches.
    try { natives.SET_MAX_WANTED_LEVEL(6); } catch (e) {}
    try { natives.SET_WANTED_MULTIPLIER(1.0); } catch (e) {}
}

function activateStandardServiceGarages() {
    // Direct mission launching can bypass parts of GTA III's main SCM garage
    // initialisation. Prime all three Pay 'n' Sprays and all three 8-Ball shops
    // without forcing their doors open.
    const serviceGarages = [3, 4, 9, 10, 21, 22];
    for (let i = 0; i < serviceGarages.length; i++) {
        try { natives.ACTIVATE_GARAGE(serviceGarages[i]); } catch (e) {}
    }
}

function applyMissionGaragePlan(missionId) {
    const plan = missionGaragePlans[missionId];
    if (!plan) return false;

    const activate = plan.activate || [];
    const open = plan.open || [];

    for (let i = 0; i < activate.length; i++) {
        try { natives.ACTIVATE_GARAGE(activate[i]); } catch (e) {}
    }

    for (let i = 0; i < open.length; i++) {
        try { natives.OPEN_GARAGE(open[i]); } catch (e) {}
    }

    return true;
}

function startMissionGarageHelper(missionId) {
    clearMissionGarageHelper();
    const hasPlan = applyMissionGaragePlan(missionId);
    if (!hasPlan) return;

    // Re-apply once after the mission SCM has finished its initial setup. We do
    // not keep forcing doors after this, so the original mission remains in charge.
    missionGarageKickTimer = setTimeout(function() {
        missionGarageKickTimer = null;
        if (coopMissionId === missionId && gta.onMission)
            applyMissionGaragePlan(missionId);
    }, 1500);
}

setTimeout(function() {
    ensurePoliceWorldState();
    activateStandardServiceGarages();
}, 750);

addNetworkHandler("coop:startMission", function(missionId) {
    coopMissionId = Number(missionId) || 0;
    clearMissionGarageHelper();

    if (gta.onMission) {
        gta.cancelMission();
    }

    setTimeout(function() {
        ensurePoliceWorldState();
        activateStandardServiceGarages();
        gta.startMission(missionId);
        message("Starting GTA III mission " + missionId + "...", COLOUR_GREEN);

        if (applyMissionGaragePlan(coopMissionId)) {
            startMissionGarageHelper(coopMissionId);
            message("Mission garage/door helper active.", COLOUR_YELLOW);
        }
    }, 250);
});

addNetworkHandler("coop:cancelMission", function() {
    coopMissionId = 0;
    clearMissionGarageHelper();

    if (gta.onMission) {
        gta.cancelMission();
        message("Mission cancelled.", COLOUR_YELLOW);
    }
});
