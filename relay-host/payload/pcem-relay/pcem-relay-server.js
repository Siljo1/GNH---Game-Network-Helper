// Siljo Game Relay Server v3.5 - PCem + Direct IP UDP/TCP tunneling
// Listens on 127.0.0.1:3010 and is meant to be reverse-proxied by Caddy at /pcem.
//
// Critical behavior:
// - Binary PCem packets are broadcast to OTHER clients in the same room.
// - Binary PCem packets are NEVER echoed back to the sender.

const http = require("http");
const crypto = require("crypto");
const dgram = require("dgram");
const fs = require("fs");
const path = require("path");
const WebSocket = require("ws");
const { cleanJoinInfo, lookupRooms } = require("./room-lookup");

const HOST = process.env.PCEM_RELAY_HOST || "127.0.0.1";
const PORT = Number(process.env.PCEM_RELAY_PORT || 3010);
const PATH = process.env.PCEM_RELAY_PATH || "/pcem";
const CLIENT_TIMEOUT_MS = Number(process.env.PCEM_RELAY_CLIENT_TIMEOUT_MS || 45000);
const UDP_HOST = process.env.PCEM_UDP_HOST || "0.0.0.0";
const UDP_PORT = Number(process.env.PCEM_UDP_PORT || 3011);
const UDP_CLIENT_TIMEOUT_MS = Number(process.env.PCEM_UDP_CLIENT_TIMEOUT_MS || 15000);
const UDP_PCEM_MAGIC = Buffer.from("SPU1");
const UDP_GAME_MAGIC = Buffer.from("SGT1");
const UDP_MAX_DATAGRAM = 4100;
const RELAY_KEY = String(process.env.SILJO_RELAY_KEY || "si").trim() || "si";
const RELAY_NAME = String(process.env.SILJO_RELAY_NAME || RELAY_KEY).trim() || RELAY_KEY;
const ACTIVITY_FILE = process.env.GAME_NETWORK_ACTIVITY_FILE || path.join(__dirname, "..", "_stack_state", "activity_game_network_rooms.json");
const ACTIVITY_LIMIT = Number(process.env.GAME_NETWORK_ACTIVITY_LIMIT || 500);

function localSqlTime(value = new Date()) {
  const d = value instanceof Date ? value : new Date(value);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function inferAppMode(message = {}) {
  const explicit = String(message.appMode || message.app_mode || "").trim().toLowerCase();
  if (explicit === "direct_game" || explicit === "helper_app") return "direct_game";
  if (explicit === "p2p_signal") return "p2p_signal";
  if (explicit === "pcem") return "pcem";

  const mode = String(message.mode || "").toLowerCase();
  const client = String(message.client || "").toLowerCase();
  if (mode.startsWith("direct-") || client.includes("mvp16")) return "direct_game";
  return "pcem";
}

function normalizeRoomPublic(message = {}, fallback = true) {
  const raw = message.roomPublic ?? message.room_public ?? message.is_public ?? message.visibility;
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "number") return raw !== 0;
  const text = String(raw ?? "").trim().toLowerCase();
  if (["0", "false", "no", "private", "hidden"].includes(text)) return false;
  if (["1", "true", "yes", "public"].includes(text)) return true;
  return fallback;
}

function activityRoomId(sourceKey, roomName) {
  return crypto.createHash("sha256")
    .update(`${sourceKey}|${normalizeRoom(roomName)}`)
    .digest("hex")
    .slice(0, 24);
}

function roomSource(appMode) {
  if (appMode === "p2p_signal") {
    return { key: "p2p_signal", label: "P2P Rendezvous", prefix: "[P2P]" };
  }
  return appMode === "direct_game"
    ? { key: "helper_app", label: "Helper App", prefix: "[Helper App]" }
    : { key: "pcem", label: "PCem", prefix: "[Pcem]" };
}

function prefixedGameName(gameName, appMode) {
  const source = roomSource(appMode);
  const cleaned = cleanGameName(gameName) || "Game";
  const bareName = cleaned.replace(/^\[(?:PCem|Helper App)\]\s*/i, "") || "Game";
  return `${source.prefix} ${bareName}`;
}

function loadActivityItems() {
  try {
    const parsed = JSON.parse(fs.readFileSync(ACTIVITY_FILE, "utf8"));
    return Array.isArray(parsed.items) ? parsed.items.filter((item) => item && typeof item === "object") : [];
  } catch (_) {
    return [];
  }
}

let activityItems = loadActivityItems();

function saveActivityItems() {
  try {
    fs.mkdirSync(path.dirname(ACTIVITY_FILE), { recursive: true });
    activityItems.sort((a, b) => {
      const at = Date.parse(String(a.updated_at || a.last_seen || a.created_at || "").replace(" ", "T")) || 0;
      const bt = Date.parse(String(b.updated_at || b.last_seen || b.created_at || "").replace(" ", "T")) || 0;
      return bt - at;
    });
    activityItems = activityItems.slice(0, Math.max(50, ACTIVITY_LIMIT));
    const temp = `${ACTIVITY_FILE}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({
      version: 1,
      updated_at: localSqlTime(),
      items: activityItems,
    }, null, 2));
    fs.renameSync(temp, ACTIVITY_FILE);
  } catch (error) {
    console.error(`[game-network-activity] write failed: ${error.message || error}`);
  }
}

function upsertRoomActivity(meta, active) {
  if (!meta || !meta.room || normalizeAppMode(meta.appMode) === "p2p_signal") return;
  const source = roomSource(meta.appMode);
  const roomPublic = meta.roomPublic !== false;
  const roomId = activityRoomId(source.key, meta.room);
  const nowText = localSqlTime();
  const createdText = meta.createdAt > 0 ? localSqlTime(meta.createdAt) : nowText;
  let item = activityItems.find((entry) =>
    String(entry.room_id || "") === roomId ||
    (!entry.room_id && roomPublic && String(entry.source || "pcem") === source.key && String(entry.code || "").toUpperCase() === meta.room)
  );

  if (!item) {
    item = { source: source.key, room_id: roomId, code: roomPublic ? meta.room : "PRIVATE" };
    activityItems.unshift(item);
  }

  const wasClosed = String(item.status || "").toLowerCase() === "closed";
  if (active && wasClosed) {
    item.created_at = createdText;
    item.closed_at = "";
  }

  item.source = source.key;
  item.source_label = source.label;
  item.room_id = roomId;
  item.code = roomPublic ? meta.room : "PRIVATE";
  item.room_public = roomPublic;
  item.visibility = roomPublic ? "public" : "private";
  item.private = !roomPublic;
  item.joinable = roomPublic;
  item.title = prefixedGameName(meta.gameName, meta.appMode);
  item.game_name = cleanGameName(meta.gameName) || "Game";
  item.game_key = "";
  item.app_mode = meta.appMode;
  item.mode = String(meta.mode || "");
  item.transport = String(meta.dataTransport || "");
  item.peers = Number(meta.peers || 0);
  item.host_port = 0;
  item.created_at = item.created_at || createdText;
  item.last_seen = nowText;
  item.updated_at = nowText;
  item.status = active ? (item.peers >= 2 ? "playing" : "open") : "closed";
  if (!active) item.closed_at = nowText;

  saveActivityItems();
}

function syncRoomActivity(roomName, active, appMode = "pcem", fallbackClient = null) {
  const normalized = normalizeRoom(roomName);
  const normalizedAppMode = normalizeAppMode(appMode || fallbackClient?.appMode);
  if (normalizedAppMode === "p2p_signal") return;
  const clients = rooms.get(roomMapKey(normalized, normalizedAppMode));
  if (active && clients && clients.size > 0) {
    upsertRoomActivity(roomPublicMeta(normalized, clients), true);
    return;
  }

  const sourceKey = roomSource(normalizedAppMode).key;
  const roomId = activityRoomId(sourceKey, normalized);
  const existing = activityItems.find((entry) =>
    String(entry.source || "pcem") === sourceKey &&
    (String(entry.room_id || "") === roomId || (!entry.room_id && String(entry.code || "").toUpperCase() === normalized)) &&
    String(entry.status || "").toLowerCase() !== "closed"
  );
  const resolvedAppMode = normalizeAppMode(existing?.app_mode || fallbackClient?.appMode || normalizedAppMode);
  upsertRoomActivity({
    room: normalized,
    gameName: existing?.game_name || fallbackClient?.gameName || "Game",
    peers: 0,
    mode: existing?.mode || fallbackClient?.mode || "tcp",
    dataTransport: existing?.transport || fallbackClient?.dataTransport || "udp",
    roomPublic: existing && Object.prototype.hasOwnProperty.call(existing, "room_public")
      ? normalizeRoomPublic({ roomPublic: existing.room_public }, true)
      : (fallbackClient?.roomPublic !== false),
    appMode: resolvedAppMode,
    createdAt: existing?.created_at ? Date.parse(String(existing.created_at).replace(" ", "T")) : now(),
    updatedAt: now(),
  }, false);
}

const server = http.createServer((req, res) => {
  if (req.url === "/" || req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({
      ok: true,
      service: "siljo-pcem-relay",
      version: 3.5,
      relayKey: RELAY_KEY,
      relayName: RELAY_NAME,
      path: PATH,
      udpHost: UDP_HOST,
      udpPort: UDP_PORT,
      udpDataPlane: true,
      directIpUdpTunnel: true,
      rooms: getRoomStats(),
      noEcho: true
    }));
    return;
  }

  if (req.url === "/activity") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({
      ok: true,
      relayKey: RELAY_KEY,
      relayName: RELAY_NAME,
      updated_at: localSqlTime(),
      items: activityItems,
    }));
    return;
  }

  res.writeHead(404);
  res.end("not found");
});

const wss = new WebSocket.Server({
  server,
  path: PATH,
  perMessageDeflate: false,
  maxPayload: 2 * 1024 * 1024,
});

const rooms = new Map();
const roomVisibility = new Map();

function now() {
  return Date.now();
}

function makeClientId() {
  return crypto.randomBytes(8).toString("hex");
}

function normalizeRoom(room) {
  const clean = String(room || "DEFAULT").trim().toUpperCase();
  return clean || "DEFAULT";
}

function normalizeAppMode(value) {
  const clean = String(value || "").trim().toLowerCase();
  if (clean === "direct_game" || clean === "helper_app") return "direct_game";
  if (clean === "p2p_signal") return "p2p_signal";
  return "pcem";
}

function roomMapKey(roomName, appMode) {
  return `${roomSource(normalizeAppMode(appMode)).key}|${normalizeRoom(roomName)}`;
}

function getRoom(roomName, appMode) {
  const key = roomMapKey(roomName, appMode);
  if (!rooms.has(key)) rooms.set(key, new Set());
  return rooms.get(key);
}

function removeFromRoom(ws) {
  if (!ws.room) return;
  const roomName = ws.room;
  const appMode = normalizeAppMode(ws.appMode);
  const roomKey = ws.roomKey || roomMapKey(roomName, appMode);
  const room = rooms.get(roomKey);

  if (room) {
    room.delete(ws);
    if (room.size === 0) {
      ws.roomPublic = roomVisibility.has(roomKey) ? roomVisibility.get(roomKey) : (ws.roomPublic !== false);
      rooms.delete(roomKey);
      syncRoomActivity(roomName, false, appMode, ws);
      roomVisibility.delete(roomKey);
    }
  }

  ws.room = null;
  ws.roomKey = null;
}

function roomPeers(roomName, appMode) {
  const room = rooms.get(roomMapKey(roomName, appMode));
  if (!room) return 0;

  let count = 0;
  for (const client of room) {
    if (client.readyState === WebSocket.OPEN) count++;
  }
  return count;
}

function sendJson(ws, payload) {
  if (ws.readyState !== WebSocket.OPEN) return;

  try {
    ws.send(JSON.stringify(payload));
  } catch (_) {}
}

function broadcastRoomInfo(roomName, appMode = "pcem") {
  const roomNameClean = normalizeRoom(roomName);
  const normalizedAppMode = normalizeAppMode(appMode);
  const key = roomMapKey(roomNameClean, normalizedAppMode);
  const room = rooms.get(key);
  if (!room) return;

  const openClients = [...room].filter((client) => client.readyState === WebSocket.OPEN);
  if (openClients.length === 0) {
    const fallbackClient = [...room][0] || null;
    rooms.delete(key);
    syncRoomActivity(roomNameClean, false, normalizedAppMode, fallbackClient);
    return;
  }

  // Remove stale sockets before publishing peer counts and lobby metadata.
  for (const client of [...room]) {
    if (client.readyState !== WebSocket.OPEN) room.delete(client);
  }

  const meta = roomPublicMeta(roomNameClean, room);
  const payload = {
    type: "room-info",
    room: roomNameClean,
    gameName: meta.gameName,
    peers: meta.peers,
    mode: meta.mode,
    dataTransport: meta.dataTransport,
    appMode: meta.appMode,
    source: meta.source,
    prefix: meta.prefix,
    displayName: meta.displayName,
    noEcho: true
  };

  for (const client of room) {
    sendJson(client, payload);
  }

  syncRoomActivity(roomNameClean, true, normalizedAppMode, meta);
}

function cleanGameName(value) {
  const text = String(value || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return text.slice(0, 80);
}

function roomPublicMeta(roomName, clients) {
  const openClients = [...clients]
    .filter((client) => client.readyState === WebSocket.OPEN)
    .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));

  const named = openClients.find((client) => cleanGameName(client.gameName));
  const primary = named || openClients[0] || null;
  const appMode = primary ? inferAppMode(primary) : "pcem";
  const source = roomSource(appMode);
  const roomKey = roomMapKey(roomName, appMode);
  const roomPublic = roomVisibility.has(roomKey) ? roomVisibility.get(roomKey) !== false : (primary?.roomPublic !== false);
  const gameName = primary ? (cleanGameName(primary.gameName) || "Game") : "Game";
  const updatedAt = openClients.reduce((max, client) => Math.max(max, client.lastSeen || 0), 0);
  const createdAt = openClients.reduce((min, client) => {
    const joined = client.joinedAt || now();
    return min === 0 ? joined : Math.min(min, joined);
  }, 0);

  return {
    room: roomName,
    gameName,
    displayName: prefixedGameName(gameName, appMode),
    appMode,
    source: source.key,
    sourceLabel: source.label,
    prefix: source.prefix,
    roomPublic,
    visibility: roomPublic ? "public" : "private",
    private: !roomPublic,
    joinable: roomPublic,
    peers: openClients.length,
    sockets: clients.size,
    mode: primary ? String(primary.mode || "tcp") : "tcp",
    dataTransport: primary ? String(primary.dataTransport || "udp") : "udp",
    createdAt,
    updatedAt,
  };
}

function getRoomStats() {
  const out = {};
  for (const [roomKey, clients] of rooms.entries()) {
    const primary = [...clients][0] || null;
    const roomName = primary?.room || roomKey.split("|").slice(1).join("|") || "DEFAULT";
    const meta = roomPublicMeta(roomName, clients);
    if (meta.appMode === "p2p_signal") continue;
    const publicRoom = meta.roomPublic ? meta.room : "PRIVATE";
    const publicKey = meta.roomPublic
      ? roomKey
      : `${meta.source}|private-${activityRoomId(meta.source, roomName).slice(0, 12)}`;
    out[publicKey] = { ...meta, room: publicRoom, code: publicRoom };
  }
  return out;
}

const FIXED_SERVER_PROFILES = Object.freeze({
  TERRARIA: "terraria", MCJAVA: "minecraft_java", GTAC03: "gta_3_gtac",
  GTACVC: "gta_vice_city_gtac", GTACSA: "gta_san_andreas_gtac", GTACIV: "gta_4_gtac",
});
function joinRoom(ws, msg = {}) {
  const roomName = normalizeRoom(msg.room);
  // Each fixed-code game room has one authoritative HOST. Check before modifying
  // membership or activity, so a second HOST cannot join somebody else's world.
  if (FIXED_SERVER_PROFILES[roomName] && inferAppMode(msg) === "direct_game") {
    const info = cleanJoinInfo(msg.joinInfo);
    if (!info || info.game_key !== FIXED_SERVER_PROFILES[roomName]) {
      sendJson(ws, { type: "error", message: `The ${roomName} code is reserved for ${FIXED_SERVER_PROFILES[roomName]}.` });
      return;
    }
    const clients = rooms.get(roomMapKey(roomName, "direct_game"));
    if (info.role === "host" && clients && [...clients].some(client => client !== ws
        && client.readyState === WebSocket.OPEN && client.lastSeen >= now() - CLIENT_TIMEOUT_MS
        && (client.joinInfo?.role === "host" || /-host$/.test(client.mode || "")))) {
      sendJson(ws, { type: "error", message: `The ${roomName} room already has a HOST on this relay.` });
      return;
    }
  }
  removeFromRoom(ws);

  ws.room = roomName;
  ws.secret = String(msg.secret || "");
  ws.mode = String(msg.mode || "both");
  ws.gameName = cleanGameName(msg.gameName);
  ws.joinInfo = cleanJoinInfo(msg.joinInfo);
  ws.client = String(msg.client || "unknown");
  ws.version = msg.version || 0;
  ws.dataTransport = String(msg.dataTransport || "websocket");
  ws.appMode = inferAppMode(msg);
  ws.roomKey = roomMapKey(roomName, ws.appMode);
  ws.roomPublic = normalizeRoomPublic(msg, true);
  // A restarted fixed-code server owns this session's visibility, even if old
  // JOIN sockets have not disconnected yet.
  if (FIXED_SERVER_PROFILES[roomName] && ws.appMode === "direct_game" && ws.joinInfo?.role === "host") {
    roomVisibility.set(ws.roomKey, ws.roomPublic);
    for (const client of rooms.get(ws.roomKey) || []) client.roomPublic = ws.roomPublic;
  }
  if (!roomVisibility.has(ws.roomKey)) {
    roomVisibility.set(ws.roomKey, ws.roomPublic);
  } else {
    ws.roomPublic = roomVisibility.get(ws.roomKey) !== false;
  }
  ws.joinedAt = now();
  ws.lastSeen = now();

  getRoom(roomName, ws.appMode).add(ws);

  console.log(`[pcem-relay] join client=${ws.clientId} source=${roomSource(ws.appMode).key} room=${roomName} peers=${roomPeers(roomName, ws.appMode)}`);

  sendJson(ws, {
    type: "hello-ok",
    service: "siljo-pcem-relay",
    version: 3.5,
    clientId: ws.clientId,
    room: roomName,
    gameName: ws.gameName || "Game",
    displayName: prefixedGameName(ws.gameName || "Game", ws.appMode),
    appMode: ws.appMode,
    source: roomSource(ws.appMode).key,
    prefix: roomSource(ws.appMode).prefix,
    peers: roomPeers(roomName, ws.appMode),
    mode: ws.mode,
    dataTransport: ws.dataTransport,
    roomPublic: ws.roomPublic,
    visibility: ws.roomPublic ? "public" : "private",
    noEcho: true,
    udpDataPlane: true,
    udpPort: UDP_PORT,
  });

  broadcastRoomInfo(roomName, ws.appMode);
}

function handleText(ws, text) {
  ws.lastSeen = now();

  let msg = null;
  try {
    msg = JSON.parse(String(text));
  } catch (_) {
    sendJson(ws, { type: "error", message: "invalid-json" });
    return;
  }

  const type = String(msg.type || "");

  if (type === "lookup-room") {
    const code = typeof msg.code === "string" ? msg.code.trim().toUpperCase() : "";
    sendJson(ws, lookupRooms(code, rooms, roomMapKey, roomPublicMeta, now() - CLIENT_TIMEOUT_MS));
    return;
  }

  if (type === "hello" || type === "join") {
    joinRoom(ws, msg);
    return;
  }

  if (type === "ping") {
    sendJson(ws, {
      type: "pong",
      time: msg.time || now(),
      room: ws.room || "DEFAULT",
      peers: ws.room ? roomPeers(ws.room, ws.appMode) : 0,
      noEcho: true,
    });
    return;
  }

  if (type === "room-info") {
    sendJson(ws, {
      type: "room-info",
      room: ws.room || "DEFAULT",
      peers: ws.room ? roomPeers(ws.room, ws.appMode) : 0,
      noEcho: true,
    });
    return;
  }

  sendJson(ws, { type: "error", message: `unknown-message-type:${type}` });
}

function handleBinary(ws, data) {
  ws.lastSeen = now();

  if (!ws.room) {
    sendJson(ws, { type: "error", message: "binary-before-join" });
    return;
  }

  const room = rooms.get(ws.roomKey || roomMapKey(ws.room, ws.appMode));
  if (!room) return;

  let sent = 0;
  let skipped = 0;

  for (const peer of room) {
    // CRITICAL FIX: no echo back to sender.
    if (peer === ws) {
      skipped++;
      continue;
    }

    if (peer.readyState !== WebSocket.OPEN) {
      skipped++;
      continue;
    }

    // Keep secret-separated private rooms.
    if (peer.secret !== ws.secret) {
      skipped++;
      continue;
    }

    try {
      peer.send(data, { binary: true, compress: false });
      sent++;
    } catch (_) {
      skipped++;
    }
  }

  ws.binaryIn = (ws.binaryIn || 0) + 1;
  ws.binaryOut = (ws.binaryOut || 0) + sent;

  if (ws.binaryIn === 1 || ws.binaryIn % 5000 === 0) {
    sendJson(ws, {
      type: "relay-stats",
      room: ws.room,
      peers: roomPeers(ws.room, ws.appMode),
      binaryIn: ws.binaryIn,
      binaryOut: ws.binaryOut,
      lastSent: sent,
      lastSkipped: skipped,
      noEcho: true,
    });

    console.log(`[pcem-relay] binary room=${ws.room} from=${ws.clientId} in=${ws.binaryIn} out=${ws.binaryOut} lastSent=${sent} skipped=${skipped}`);
  }
}

wss.on("connection", (ws, req) => {
  // Low-latency relay: disable Nagle on the underlying TCP socket.
  // This avoids delaying small game packets while waiting for more data.
  if (ws._socket && typeof ws._socket.setNoDelay === "function") {
    ws._socket.setNoDelay(true);
  }
  if (ws._socket && typeof ws._socket.setKeepAlive === "function") {
    ws._socket.setKeepAlive(true, 10000);
  }

  ws.clientId = makeClientId();
  ws.room = null;
  ws.roomKey = null;
  ws.secret = "";
  ws.mode = "both";
  ws.gameName = "";
  ws.joinedAt = now();
  ws.client = "unknown";
  ws.version = 0;
  ws.dataTransport = "websocket";
  ws.appMode = "pcem";
  ws.roomPublic = true;
  ws.lastSeen = now();
  ws.binaryIn = 0;
  ws.binaryOut = 0;

  const ip = req.headers["cf-connecting-ip"] || req.socket.remoteAddress || "-";
  console.log(`[pcem-relay] connected client=${ws.clientId} ip=${ip}`);

  sendJson(ws, {
    type: "welcome",
    service: "siljo-pcem-relay",
    version: 3.5,
    clientId: ws.clientId,
    path: req.url,
    noEcho: true,
    udpDataPlane: true,
    udpPort: UDP_PORT,
  });

  ws.on("message", (data, isBinary) => {
    if (isBinary) handleBinary(ws, data);
    else handleText(ws, data.toString("utf8"));
  });

  ws.on("close", () => {
    const room = ws.room;
    const appMode = ws.appMode;
    console.log(`[pcem-relay] disconnected client=${ws.clientId} source=${roomSource(appMode).key} room=${room || "-"}`);
    removeFromRoom(ws);
    if (room) broadcastRoomInfo(room, appMode);
  });

  ws.on("error", () => {
    const room = ws.room;
    const appMode = ws.appMode;
    console.log(`[pcem-relay] error client=${ws.clientId} source=${roomSource(appMode).key} room=${room || "-"}`);
    removeFromRoom(ws);
    if (room) broadcastRoomInfo(room, appMode);
  });
});

setInterval(() => {
  const cutoff = now() - CLIENT_TIMEOUT_MS;

  for (const [roomKey, clients] of rooms.entries()) {
    let changed = false;
    const fallbackClient = [...clients][0] || null;
    const roomName = fallbackClient?.room || roomKey.split("|").slice(1).join("|") || "DEFAULT";
    const appMode = normalizeAppMode(
      fallbackClient?.appMode ||
      (roomKey.startsWith("helper_app|") ? "direct_game" : roomKey.startsWith("p2p_signal|") ? "p2p_signal" : "pcem")
    );

    for (const ws of [...clients]) {
      if (ws.readyState !== WebSocket.OPEN || ws.lastSeen < cutoff) {
        try { ws.close(1000, "timeout"); } catch (_) {}
        clients.delete(ws);
        changed = true;
      }
    }

    if (clients.size === 0) {
      if (fallbackClient) fallbackClient.roomPublic = roomVisibility.has(roomKey) ? roomVisibility.get(roomKey) : (fallbackClient.roomPublic !== false);
      rooms.delete(roomKey);
      syncRoomActivity(roomName, false, appMode, fallbackClient);
      roomVisibility.delete(roomKey);
    } else if (changed) broadcastRoomInfo(roomName, appMode);
  }
}, 10000);


// ---------------------------------------------------------------------------
// MVP11 direct UDP packet data plane
// ---------------------------------------------------------------------------
const udpSocket = dgram.createSocket("udp4");
const udpClients = new Map();
const udpClientEndpoints = new Map();

function udpEndpointKey(rinfo) {
  return `${rinfo.address}:${rinfo.port}`;
}

function validUdpRoom(room) {
  return /^[A-Z0-9_-]{1,32}$/.test(room);
}

function udpMatchingClients(room, secret, appMode = null) {
  const result = [];
  const normalizedAppMode = appMode ? normalizeAppMode(appMode) : null;
  for (const client of udpClients.values()) {
    if (client.room !== room || client.secret !== secret) continue;
    if (normalizedAppMode && normalizeAppMode(client.appMode) !== normalizedAppMode) continue;
    result.push(client);
  }
  return result;
}

function udpRoomPeers(room, secret, appMode) {
  return udpMatchingClients(room, secret, appMode).length;
}

function udpSendJson(client, payload) {
  const data = Buffer.from(JSON.stringify(payload));
  udpSocket.send(data, client.port, client.address, () => {});
}

function broadcastUdpRoomInfo(room, secret, appMode) {
  const peers = udpRoomPeers(room, secret, appMode);
  for (const client of udpMatchingClients(room, secret, appMode)) {
    udpSendJson(client, {
      type: "udp-room-info",
      service: "siljo-pcem-relay",
      version: 1,
      room,
      peers,
      udpPort: UDP_PORT,
    });
  }
}

function removeUdpClientByKey(key) {
  const client = udpClients.get(key);
  if (!client) return;

  udpClients.delete(key);
  if (udpClientEndpoints.get(client.clientId) === key) {
    udpClientEndpoints.delete(client.clientId);
  }
  broadcastUdpRoomInfo(client.room, client.secret, client.appMode);
}

function registerUdpClient(message, rinfo) {
  const room = normalizeRoom(message.room);
  const secret = String(message.secret || "").slice(0, 128);
  const clientId = String(message.clientId || "").slice(0, 64);

  if (!validUdpRoom(room) || !clientId) {
    udpSocket.send(
      Buffer.from(JSON.stringify({ type: "error", message: "invalid-udp-registration" })),
      rinfo.port,
      rinfo.address,
      () => {},
    );
    return;
  }

  const key = udpEndpointKey(rinfo);
  const oldKey = udpClientEndpoints.get(clientId);
  if (oldKey && oldKey !== key) {
    udpClients.delete(oldKey);
  }

  const existing = udpClients.get(key);
  const client = existing || {
    address: rinfo.address,
    port: rinfo.port,
    family: rinfo.family,
    rxPackets: 0,
    txPackets: 0,
  };

  client.room = room;
  client.secret = secret;
  client.clientId = clientId;
  client.mode = String(message.mode || "tcp");
  client.appMode = inferAppMode(message);
  client.lastSeen = now();
  client.address = rinfo.address;
  client.port = rinfo.port;

  udpClients.set(key, client);
  udpClientEndpoints.set(clientId, key);

  const peers = udpRoomPeers(room, secret, client.appMode);
  udpSendJson(client, {
    type: "registered",
    service: "siljo-pcem-relay",
    version: 1,
    room,
    peers,
    udpPort: UDP_PORT,
    noEcho: true,
  });
  broadcastUdpRoomInfo(room, secret, client.appMode);

  if (!existing) {
    console.log(`[pcem-udp] register client=${clientId} source=${roomSource(client.appMode).key} endpoint=${key} room=${room} peers=${peers}`);
  }
}

function handleUdpControl(data, rinfo) {
  let message;
  try {
    message = JSON.parse(data.toString("utf8"));
  } catch (_) {
    return;
  }

  const type = String(message.type || "");
  const key = udpEndpointKey(rinfo);

  if (type === "register") {
    registerUdpClient(message, rinfo);
    return;
  }

  const client = udpClients.get(key);
  if (!client || client.clientId !== String(message.clientId || "")) {
    udpSocket.send(
      Buffer.from(JSON.stringify({ type: "error", message: "not-registered" })),
      rinfo.port,
      rinfo.address,
      () => {},
    );
    return;
  }
  client.lastSeen = now();

  if (type === "unregister") {
    console.log(`[pcem-udp] unregister client=${client.clientId} endpoint=${key} room=${client.room}`);
    removeUdpClientByKey(key);
  }
}

function handleUdpData(data, rinfo) {
  const isPcemFrame = data.length >= UDP_PCEM_MAGIC.length + 14 &&
    data.subarray(0, UDP_PCEM_MAGIC.length).equals(UDP_PCEM_MAGIC);
  const isDirectGameFrame = data.length >= 13 &&
    data.subarray(0, UDP_GAME_MAGIC.length).equals(UDP_GAME_MAGIC);

  if ((!isPcemFrame && !isDirectGameFrame) || data.length > UDP_MAX_DATAGRAM) return;

  const key = udpEndpointKey(rinfo);
  const sender = udpClients.get(key);
  if (!sender) return;

  sender.lastSeen = now();
  sender.rxPackets++;

  const frameAppMode = isDirectGameFrame ? "direct_game" : "pcem";
  if (normalizeAppMode(sender.appMode) !== frameAppMode) return;

  let sent = 0;
  for (const peer of udpMatchingClients(sender.room, sender.secret, frameAppMode)) {
    if (peer.clientId === sender.clientId) continue;
    udpSocket.send(data, peer.port, peer.address, () => {});
    peer.txPackets++;
    sent++;
  }

  if (sender.rxPackets === 1 || sender.rxPackets % 10000 === 0) {
    console.log(`[pcem-udp] data room=${sender.room} from=${sender.clientId} packets=${sender.rxPackets} forwarded=${sent}`);
  }
}

udpSocket.on("message", (data, rinfo) => {
  const isPcemFrame = data.length >= UDP_PCEM_MAGIC.length &&
    data.subarray(0, UDP_PCEM_MAGIC.length).equals(UDP_PCEM_MAGIC);
  const isDirectGameFrame = data.length >= UDP_GAME_MAGIC.length &&
    data.subarray(0, UDP_GAME_MAGIC.length).equals(UDP_GAME_MAGIC);

  if (isPcemFrame || isDirectGameFrame) {
    handleUdpData(data, rinfo);
  } else {
    handleUdpControl(data, rinfo);
  }
});

udpSocket.on("error", (error) => {
  console.error(`[pcem-udp] socket error: ${error.stack || error}`);
});

setInterval(() => {
  const cutoff = now() - UDP_CLIENT_TIMEOUT_MS;
  for (const [key, client] of [...udpClients.entries()]) {
    if (client.lastSeen < cutoff) {
      console.log(`[pcem-udp] timeout client=${client.clientId} endpoint=${key} room=${client.room}`);
      removeUdpClientByKey(key);
    }
  }
}, 3000);

udpSocket.bind(UDP_PORT, UDP_HOST, () => {
  console.log(`[pcem-udp] listening udp://${UDP_HOST}:${UDP_PORT}`);
  console.log("[pcem-udp] PCem Ethernet + MVP15 Direct IP UDP data plane noEcho=true");
});

server.listen(PORT, HOST, () => {
  console.log(`[pcem-relay] listening ws://${HOST}:${PORT}${PATH}`);
  console.log("[pcem-relay] version=3.5 roomDirectory=true sourceSeparatedRooms=true activityHistory=true noEcho=true wsFallback=true udpDataPlane=true directIpUdpTunnel=true directIpTcpTunnel=true");
  console.log(`[pcem-relay] node=${RELAY_KEY} (${RELAY_NAME}) control=${PATH} udp=${UDP_PORT}`);
  console.log(`[pcem-relay] Direct data: udp://${UDP_HOST}:${UDP_PORT}`);
});
