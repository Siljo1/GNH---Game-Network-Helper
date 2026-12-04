import { ChatConnection } from "./session.js";
const { invoke } = window.__TAURI__.core;
const hud = document.getElementById("hud"), feed = document.getElementById("feed");
const input = document.getElementById("chatInput"), inputWrap = document.getElementById("inputWrap");
const label = document.getElementById("sessionLabel");
const roomEl = document.getElementById("room"), nickEl = document.getElementById("nick");
let lastStatus = "Waiting for a GNH room", lastReported = "";
let session = null, inputOpen = false, fadeTimer = null, refreshVersion = 0, pendingInput = false;
function show() {
  clearTimeout(fadeTimer); hud.classList.remove("faded");
  if (!inputOpen) fadeTimer = setTimeout(() => hud.classList.add("faded"), 5000);
}
function line(message) {
  if (message.type === "clear") { feed.replaceChildren(); return; }
  const div = document.createElement("div"); div.className = `line${message.type === "sys" ? " sys" : ""}`;
  const timestamp = document.createElement("span"); timestamp.className = "ts";
  timestamp.textContent = String(message.ts || new Date().toLocaleTimeString()).slice(0, 30); div.append(timestamp);
  if (message.type === "msg") {
    const nick = document.createElement("span"); nick.className = "nick";
    nick.textContent = `${String(message.nick || "?").slice(0, 20)}: `;
    nick.style.color = message.nick === session?.nick ? "#39ff14" : "#7dcfff"; div.append(nick);
  }
  div.append(document.createTextNode(String(message.text || "").slice(0, 1000))); feed.append(div);
  while (feed.children.length > 30) feed.firstChild.remove();
  [...feed.children].forEach((el, i) => el.classList.toggle("fading", i < feed.children.length - 3));
  feed.scrollTop = feed.scrollHeight; show();
}
const chat = new ChatConnection({
  onState(state, detail = "") {
    const status = state === "joined" ? "Connected" : state.replaceAll("-", " ");
    lastStatus = `${status}${detail ? `: ${detail}` : ""}`;
    label.textContent = session ? `${session.room_code} · ${session.nick} · ${lastStatus}` : "Chat closed";
    label.title = label.textContent;
    const report = `${session?.room_code}|${state}|${detail}`;
    if (session && report !== lastReported) {
      lastReported = report;
      void invoke("report_chat_overlay_status", { room: session.room_code, status: state, detail }).catch(() => {});
    }
    if (["room-error", "websocket-error", "connection-timeout", "join-timeout"].includes(state)) line({ type: "sys", text: lastStatus });
    if (state === "joined" && pendingInput) { pendingInput = false; void openInput(); }
    show();
  }, onEvent: line,
});
async function refresh(force = false) {
  const version = ++refreshVersion;
  const next = await invoke("chat_overlay_session");
  if (version !== refreshVersion) return;
  const requested = Boolean(next && (next.input_requested || (!session && pendingInput)));
  const changed = JSON.stringify([next?.wire_room, next?.nick]) !== JSON.stringify([session?.wire_room, session?.nick]);
  session = next;
  roomEl.value = next?.room_code || ""; nickEl.value = next?.nick || "";
  if (changed) {
    pendingInput = requested; inputOpen = false; input.value = ""; inputWrap.classList.add("hidden"); feed.replaceChildren();
    if (next?.hotkey_status) line({ type: "sys", text: next.hotkey_status });
  }
  chat.setSession(next, { force });
  if (requested) { pendingInput = !chat.joined; void openInput(); }
}
async function openInput() {
  try {
    await invoke("chat_overlay_input", { active: true });
    inputOpen = true; show();
    if (!chat.joined) {
      pendingInput = true; inputWrap.classList.add("hidden");
      line({ type: "sys", text: lastStatus }); roomEl.focus(); return;
    }
    pendingInput = false; inputWrap.classList.remove("hidden");
    input.focus(); setTimeout(() => { if (inputOpen && chat.joined) input.focus(); }, 40);
  } catch (error) { line({ type: "sys", text: String(error) }); }
}
async function closeInput(restoreFocus = true) {
  pendingInput = false; inputOpen = false; inputWrap.classList.add("hidden"); show();
  try { await invoke("chat_overlay_input", { active: false, restoreFocus }); } catch {}
}
input.addEventListener("keydown", event => {
  if (event.key === "Escape") { event.preventDefault(); input.value = ""; void closeInput(); }
  if (event.key === "Enter" && !event.isComposing) {
    event.preventDefault();
    if (!input.value.trim() || chat.send(input.value)) { input.value = ""; void closeInput(); }
    else line({ type: "sys", text: "Chat is reconnecting; message has not been sent." });
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") { pendingInput = false; void closeInput(); }
});
document.getElementById("joinWrap").addEventListener("submit", async event => {
  event.preventDefault();
  const room = roomEl.value.trim().toUpperCase(), nick = nickEl.value.trim() || "Player";
  if (!/^[A-Z0-9]{6}$/.test(room)) { line({ type: "sys", text: "Enter the six-character room code." }); return; }
  try {
    await invoke("set_chat_overlay_identity", { room, nick });
    await refresh(true);
  } catch (error) { line({ type: "sys", text: String(error) }); }
});
document.getElementById("exitBtn").addEventListener("click", async () => {
  await closeInput();
  try { await invoke("hide_chat_overlay"); } catch (error) { line({ type: "sys", text: String(error) }); }
});
window.addEventListener("blur", () => { if (inputOpen || pendingInput) void closeInput(false); });
window.addEventListener("beforeunload", () => chat.setSession(null));
try {
  await window.__TAURI__.event.listen("chat-open-input", () => void openInput());
  await window.__TAURI__.event.listen("chat-session-changed", () => void refresh().catch(error => line({ type: "sys", text: String(error) })));
} catch (error) { line({ type: "sys", text: `Chat event setup failed: ${error}` }); }
try { await refresh(); } catch (error) { line({ type: "sys", text: `Chat session setup failed: ${error}` }); }
