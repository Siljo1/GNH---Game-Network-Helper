"use strict";

// Read-only room lookup. No join, relay registration, broadcasts or activity
// writes occur here. The caller already knows the complete private/public code.
const MODES = new Set(["udp", "tcp", "mixed", "directplay", "auto", "native_room"]);
function clean(value, max = 128) {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "";
}
function cleanJoinInfo(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const gameKey = clean(value.game_key, 80).toLowerCase();
  const role = clean(value.role, 8).toLowerCase();
  if (!/^[a-z0-9_]*$/.test(gameKey) || !["host", "join"].includes(role)) return null;
  const protocol = clean(value.direct_protocol, 24).toLowerCase();
  const ports = clean(value.direct_ports, 512);
  return {
    game_key: gameKey,
    role,
    direct_protocol: MODES.has(protocol) ? protocol : "",
    direct_ports: /^[0-9,;\s-]*$/.test(ports) ? ports : "",
    dedicated: typeof value.dedicated === "boolean" ? value.dedicated : null,
    network_mode: ["tcp", "ipx", "both"].includes(value.network_mode) ? value.network_mode : "",
    data_transport: ["udp", "websocket"].includes(value.data_transport) ? value.data_transport : "",
  };
}
function lookupRooms(code, rooms, roomMapKey, roomPublicMeta, cutoff) {
  if (typeof code !== "string" || !/^(?:[A-Z0-9]{6}|TERRARIA)$/.test(code)) {
    return { type: "room-lookup", ok: false, code: "", rooms: [], error: "invalid-room-code" };
  }
  const found = [];
  for (const appMode of ["pcem", "direct_game"]) {
    const clients = rooms.get(roomMapKey(code, appMode));
    if (!clients) continue;
    const open = [...clients].filter(c => c.readyState === 1 && c.lastSeen >= cutoff)
      .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
    if (!open.length) continue;
    const hosts = open.filter(c => c.joinInfo?.role === "host");
    // Direct games need their HOST. PCem is a peer mesh and can continue after
    // its original creator leaves. Legacy clients retain the exact-name fallback.
    const legacy = open.filter(c => !c.joinInfo);
    const primary = hosts[0] || legacy.find(c => /-host$/.test(c.mode || "")) || legacy[0]
      || (appMode === "pcem" ? open.find(c => clean(c.gameName)) || open[0] : null);
    if (!primary) continue;
    const meta = roomPublicMeta(code, new Set([primary]));
    const info = primary.joinInfo || {};
    found.push({
      code, source: "relay", app_mode: appMode,
      game_key: info.game_key || "", game_name: clean(meta.gameName, 80),
      network_mode: info.network_mode || (appMode === "pcem" ? clean(meta.mode, 16) : ""),
      data_transport: info.data_transport || clean(meta.dataTransport, 16),
      direct_protocol: info.direct_protocol || "", direct_ports: info.direct_ports || "",
      dedicated: typeof info.dedicated === "boolean" ? info.dedicated : null,
    });
  }
  return { type: "room-lookup", ok: true, code, rooms: found };
}
module.exports = { cleanJoinInfo, lookupRooms };
