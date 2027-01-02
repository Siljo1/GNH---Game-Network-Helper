// Pure room-to-catalog selection. No host paths, arguments or code are accepted.
export type AutoJoinMode = "pcem" | "direct_game" | "ipxwrapper" | "dosbox";
export type AutoJoinRoom = {
  code: string; source: string; app_mode: string; game_key: string; game_name: string;
  network_mode: string; data_transport: string; direct_protocol: string; direct_ports: string;
  dedicated: boolean | null; relay_key: string; relay_url: string;
};
export type AutoJoinResult = { code: string; rooms: AutoJoinRoom[]; warnings: string[] };
export type AutoJoinWindowsGame = { key: string; name: string; legacyName?: string; protocol: string; ipxKey?: string };
export type AutoJoinDosboxGame = { key: string; name: string; network_mode: string };
export type AutoJoinSelection = {
  room: AutoJoinRoom; mode: AutoJoinMode; profile: string; name: string; title: string;
};

// One readable, case-insensitive dedicated-server code; random codes retain
// their existing validation and read-only profile lookup.
export function normalizeJoinCode(value: string): string {
  const code = value.trim().toUpperCase();
  return code;
}

type LookupClock = { now: () => number; sleep: (milliseconds: number) => Promise<void> };

// The HOST code is visible before its room registration has finished. An empty
// read-only lookup is temporary; do not start a JOIN under the old profile yet.
// Real metadata/transport errors retain the existing manual fallback behavior.
export async function lookupRoomWithHostWait(
  lookup: () => Promise<AutoJoinResult>, requestedCode: string,
  onWaiting: () => void = () => {},
  clock: LookupClock = { now: () => Date.now(), sleep: ms => new Promise(resolve => setTimeout(resolve, ms)) },
): Promise<AutoJoinResult> {
  const code = normalizeJoinCode(requestedCode);
  const deadline = clock.now() + 12_000;
  for (let attempt = 0; ; attempt++) {
    const result = await lookup();
    if (result?.code !== code || !Array.isArray(result.rooms) || result.rooms.length !== 0
        || attempt >= 12) return result;
    const remaining = deadline - clock.now();
    if (remaining <= 0) return result;
    if (attempt === 0) onWaiting();
    await clock.sleep(Math.min(1_000, remaining));
  }
}

const aliases = [
  ["strongholdcrusader", "strongholdcrusaderhd"],
  ["strongholdcrusaderextreme", "strongholdcrusaderextremehd"],
  ["carmageddon2", "carma2"],
  ["jediknight", "jediknightdf2"],
  ["carmageddon3", "carmageddontdr2000"],
  ["lordsofmagic", "lordsmagicse", "lordsofmagicse", "lom", "lomse"],
  ["starwarsracer", "swracer", "starwarsepisodeiracer", "starwarsepisode1racer"],
  ["worms2", "worms2plus"], ["fifa98", "fifaroadtoworldcup98"],
  ["daytonausa", "daytonausadeluxe", "daytonausadeluxeedition", "daytonadeluxe"],
  ["awayteam", "startrekawayteam"],
];
function key(value: string): string { return value.toLowerCase().replace(/[^a-z0-9]/g, ""); }
function sameIpxKey(a: string, b: string): boolean {
  const x = key(a), y = key(b);
  return x === y || aliases.some(group => group.includes(x) && group.includes(y));
}
function title(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 80);
}
function portList(value: string): boolean {
  if (!value) return true;
  if (value.length > 512 || !/^[0-9,;\s-]+$/.test(value)) return false;
  return value.trim().split(/[,;\s]+/).every(part => {
    const bounds = part.split("-");
    return bounds.length <= 2 && bounds.every(n => /^\d+$/.test(n) && +n >= 1 && +n <= 65535)
      && (bounds.length === 1 || +bounds[0] <= +bounds[1]);
  });
}
export function resolveAutoJoin(
  result: AutoJoinResult, requestedCode: string,
  windows: readonly AutoJoinWindowsGame[], dosbox: readonly AutoJoinDosboxGame[],
): AutoJoinSelection {
  const code = normalizeJoinCode(requestedCode);
  if (!/^(?:[A-Z0-9]{6}|TERRARIA)$/.test(code) || result?.code !== code || !Array.isArray(result.rooms)) {
    throw Error("Room lookup did not match the requested code.");
  }
  if (!result.rooms.length) {
    const warning = result.warnings?.[0];
    throw Error(`No active HOST found for ${code}.${warning ? ` ${warning}` : " Check the code and that the HOST room is running."}`);
  }
  if (result.rooms.length !== 1) throw Error("This code matches more than one room. Use manual Join room with the intended game and relay.");
  const room = result.rooms[0];
  if (code === "TERRARIA" && (room.source !== "relay" || room.app_mode !== "direct_game" || room.game_key !== "terraria")) {
    throw Error("The terraria code must identify a Terraria HOST on the selected relay.");
  }
  if (room.code !== code || typeof room.game_key !== "string" || typeof room.game_name !== "string"
      || typeof room.direct_ports !== "string" || !portList(room.direct_ports)
      || (room.dedicated !== null && typeof room.dedicated !== "boolean")) {
    throw Error("The room returned incomplete or invalid game metadata.");
  }
  let mode: AutoJoinMode, profile = "", name = "";
  if (room.source === "relay" && room.app_mode === "pcem") {
    if (!["tcp", "ipx", "both"].includes(room.network_mode)) throw Error("The PCem room did not advertise a supported network mode.");
    mode = "pcem"; name = title(room.game_name) || "PCem game";
  } else if (room.source === "relay" && room.app_mode === "direct_game") {
    let matches = windows.filter(game => game.protocol !== "ipxwrapper" && game.protocol !== "native"
      && game.key === room.game_key);
    // Older HOSTs have only a title: accept an exact, unique catalog name.
    // Never infer a game from a partial/fuzzy title or a JOIN player's selection.
    if (!room.game_key) {
      const roomName = title(room.game_name).toLowerCase();
      matches = windows.filter(game => game.protocol !== "ipxwrapper" && game.protocol !== "native"
        && (game.name.toLowerCase() === roomName || game.legacyName?.toLowerCase() === roomName));
    }
    if (matches.length !== 1) throw Error("This HOST does not identify a unique installed GNH game profile. Update the HOST or use manual Join room.");
    const game = matches[0];
    if (room.direct_protocol && room.direct_protocol !== game.protocol) throw Error("The room protocol does not match this game profile.");
    mode = "direct_game"; profile = game.key; name = game.name;
  } else if (room.source === "web" && room.app_mode === "web") {
    const dos = dosbox.filter(game => game.key === room.game_key && game.network_mode !== "none"
      && (game.network_mode === "ipx" ? room.network_mode === "ipx"
        : game.network_mode === "nullmodem" ? room.network_mode === "direct"
          : game.network_mode === "screenmirror" && ["portforward", "vpn"].includes(room.network_mode)));
    const ipx = ["portforward", "vpn"].includes(room.network_mode)
      ? windows.filter(game => game.protocol === "ipxwrapper" && game.ipxKey && sameIpxKey(game.ipxKey, room.game_key)) : [];
    if (dos.length + ipx.length !== 1) throw Error("The room game is unknown or ambiguous in this GNH catalog. Use manual Join room or update GNH.");
    if (dos.length) { mode = "dosbox"; profile = dos[0].key; name = dos[0].name; }
    else { mode = "ipxwrapper"; profile = ipx[0].key; name = ipx[0].name; }
  } else throw Error("The room uses an unsupported GNH connection type.");
  return { room, mode, profile, name, title: title(room.game_name) || name };
}
