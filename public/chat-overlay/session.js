// A single managed connection; stale sockets/timers cannot rejoin an old room.
export class ChatConnection {
  constructor({ WebSocketClass = globalThis.WebSocket, setTimer = setTimeout,
    clearTimer = clearTimeout, onState = () => {}, onEvent = () => {} } = {}) {
    Object.assign(this, { WebSocketClass, onState, onEvent });
    // Browser Window timer methods need their original receiver in WebView2.
    this.setTimer = setTimer.bind(globalThis); this.clearTimer = clearTimer.bind(globalThis);
    this.generation = 0; this.session = null; this.joined = false; this.retry = null;
    this.deadline = null; this.socket = null; this.attempt = 0;
  }
  setSession(session, { force = false } = {}) {
    const next = session ? JSON.stringify([session.url, session.room_code || session.wire_room, session.nick, session.profile]) : "";
    if (!force && next && next === this.key) return;
    this.generation++;
    this.clearTimer(this.retry); this.clearTimer(this.deadline);
    this.retry = this.deadline = null;
    const previous = this.socket; this.socket = null;
    this.session = session; this.key = next; this.joined = false; this.attempt = 0;
    try { previous?.close(); } catch {}
    if (session) this.connect(this.generation);
    else this.onState("closed");
  }
  connect(generation) {
    if (generation !== this.generation || !this.session) return;
    const session = this.session;
    const room = session.room_code || session.wire_room;
    this.onState("connecting", session.url);
    let socket;
    try { socket = new this.WebSocketClass(session.url); }
    catch (error) { this.onState("websocket-error", String(error)); this.schedule(generation); return; }
    this.socket = socket;
    const current = () => generation === this.generation && socket === this.socket;
    this.deadline = this.setTimer(() => {
      if (current() && !this.joined) { this.onState("connection-timeout", "WebSocket did not open within 10 s"); socket.close(); }
    }, 10000);
    socket.onopen = () => {
      if (!current()) return;
      this.clearTimer(this.deadline);
      this.onState("joining", room);
      socket.send(JSON.stringify({ type: "join", room, nick: session.nick,
        ...(session.profile ? { gnh_profile: session.profile } : {}) }));
      this.deadline = this.setTimer(() => {
        if (current() && !this.joined) { this.onState("join-timeout", "Chat server did not confirm the room within 10 s"); socket.close(); }
      }, 10000);
    };
    socket.onmessage = event => {
      if (!current() || typeof event.data !== "string" || event.data.length > 65536) return;
      let m; try { m = JSON.parse(event.data); } catch { return; }
      if (!m || typeof m !== "object") return;
      if (m.type === "joined" && (m.channel || m.room) === room) {
        this.clearTimer(this.deadline); this.deadline = null;
        this.joined = true; this.attempt = 0; this.onState("joined"); return;
      }
      if (m.type === "err") {
        this.onState("room-error", String(m.code || "unknown"));
        return;
      }
      if (!this.joined) return;
      if (m.type === "history" && Array.isArray(m.items)) {
        this.onEvent({ type: "clear" });
        for (const item of m.items.slice(-30)) if (item && ["msg", "sys"].includes(item.type)) this.onEvent(item);
      } else if (["msg", "sys", "clear"].includes(m.type)) this.onEvent(m);
    };
    socket.onerror = () => { if (current()) this.onState("websocket-error", "WebSocket connection failed; check the chat service, TLS and allowed Origin"); };
    socket.onclose = event => {
      if (!current()) return;
      this.onState("socket-closed", event?.code ? `WebSocket ${event.code}${event.reason ? `: ${event.reason}` : ""}` : "Connection closed");
      this.clearTimer(this.deadline); this.deadline = null;
      this.socket = null; this.joined = false; this.schedule(generation);
    };
  }
  schedule(generation) {
    if (generation !== this.generation || !this.session) return;
    this.onState("reconnecting");
    this.clearTimer(this.retry);
    this.retry = this.setTimer(() => { this.retry = null; this.connect(generation); }, Math.min(10000, 1200 * 2 ** Math.min(this.attempt++, 4)));
  }
  send(text) {
    if (!this.joined || this.socket?.readyState !== 1) return false;
    const value = String(text).replace(/[\x00-\x1f\x7f]/g, "").trim().slice(0, 200);
    if (!value) return false;
    this.socket.send(JSON.stringify({ type: "msg", text: value })); return true;
  }
}
