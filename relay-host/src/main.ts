import { invoke } from "@tauri-apps/api/core";
import "./style.css";

type RelayConfig = {
  relay_key: string;
  relay_name: string;
  hostname: string;
  udp_port: number;
  port_min: number;
  port_max: number;
  manager_token: string;
  upnp: boolean;
  relay_ttl: number;
  mode: "production" | "test";
  test_http_port: number;
  test_node_port: number;
  test_udp_port: number;
  test_manager_port: number;
  test_port_min: number;
  test_port_max: number;
};

type InitResponse = {
  root: string;
  config: RelayConfig;
  version: string;
  installed: boolean;
  data_backup: string | null;
};
type ActionResponse = { ok: boolean; lines: string[] };
type HostStatus = {
  online: boolean;
  running: boolean;
  node_ok: boolean;
  manager_ok: boolean;
  caddy_ok: boolean;
  active_rooms: number;
  upnp_enabled: boolean;
  upnp_ok: boolean;
  public_ip: string;
  public_ip_public: boolean;
  mode: RelayConfig["mode"];
};
type CaddyStatus = {
  installed: string | null;
  latest: string | null;
  update_available: boolean;
  message: string | null;
};

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <header class="card hero">
    <div class="brand">
      <img src="/branding/siljo-planet.webp" alt="Siljo Planet" width="150" height="57" />
      <div><h1>www.siljo-planet.net : Relay Host</h1><p>Host a relay node for Game Network Helper multiplayer.</p></div>
    </div>
    <div class="header-actions"><button id="theme" class="secondary compact" type="button"></button></div>
  </header>

  <p id="notice" class="notice" role="status" hidden></p>

  <main id="relayHostMain">
    <section class="card control-card" aria-labelledby="controlTitle">
      <div class="row">
        <h2 id="controlTitle">Relay control</h2>
        <button id="refreshStatus" class="secondary compact" type="button">Refresh</button>
      </div>
      <div class="state">
        <span class="status-dot" id="relayDot" aria-hidden="true"></span>
        <strong id="relayStatus">Checking…</strong>
        <span id="statusMode" class="muted"></span>
      </div>
      <div class="stats">
        <div><span>Active rooms</span><b id="statusRooms">—</b></div>
        <div><span>Public IP</span><b id="statusPublicIp">—</b></div>
        <div><span>UPnP</span><b id="statusUpnp">—</b></div>
        <div><span>Node relay</span><b id="statusNode">—</b></div>
        <div><span>Manager</span><b id="statusManager">—</b></div>
        <div><span>Caddy</span><b id="statusCaddy">—</b></div>
      </div>
      <div class="actions">
        <button id="prepare" class="secondary" type="button">Prepare Relay Host</button>
        <button id="start" type="button">Start relay</button>
        <button id="stop" class="secondary stop" type="button">Stop relay</button>
      </div>
      <div class="actions">
        <button id="folder" class="secondary compact" type="button">Open data folder</button>
        <button id="diagnostics" class="secondary compact" type="button">Diagnostics</button>
      </div>
      <p id="busy" class="muted" role="status" hidden></p>
    </section>

    <section class="card settings" aria-labelledby="settingsTitle">
      <h2 id="settingsTitle">Relay settings</h2>
      <fieldset id="configFields" disabled>
        <h3>Provided by Administrator</h3>
        <p>Enter the relay key and public hostname supplied by your network administrator.</p>
        <div class="fields">
          <label>Relay key<input id="relay_key" placeholder="remote-1" autocomplete="off" /></label>
          <label>Public hostname<input id="hostname" placeholder="relay.example.com" autocomplete="off" /></label>
          <label>Relay name<input id="relay_name" /></label>
          <label>Mode<select id="mode"><option value="test">Test</option><option value="production">Production</option></select></label>
        </div>
        <p id="modeHint" class="muted"></p>
        <details>
          <summary>Advanced settings</summary>
          <label class="check"><input id="upnp" type="checkbox" /> Automatically map relay ports with UPnP</label>
          <label for="manager_token">Manager token</label>
          <div class="actions token">
            <input id="manager_token" type="password" autocomplete="off" />
            <button id="toggleToken" class="secondary compact" type="button">Show</button>
            <button id="copyToken" class="secondary compact" type="button">Copy</button>
            <button id="regenerateToken" class="secondary compact" type="button">Regenerate</button>
          </div>
        </details>
        <button id="save" class="secondary" type="button">Save settings</button>
      </fieldset>
      <p id="settingsLocked" class="muted" hidden>Stop the relay to edit its settings.</p>
    </section>

    <section class="card caddy-card" aria-labelledby="caddyTitle">
      <div class="row">
        <h2 id="caddyTitle">Caddy</h2>
        <button id="checkCaddy" class="secondary compact" type="button">Check for updates</button>
      </div>
      <p id="caddyVersions" class="muted" aria-live="polite">Checking Caddy…</p>
      <p id="caddyNotice" class="notice" role="status" hidden></p>
      <button id="downloadCaddy" type="button">Download Caddy</button>
    </section>

    <section class="card connection" aria-labelledby="connectionTitle">
      <div class="row">
        <h2 id="connectionTitle">Connection details for administrator</h2>
        <button id="copyConnection" class="secondary compact" type="button">Copy details</button>
      </div>
      <p>Share these details privately with your network administrator. They include the manager token.</p>
    </section>

    <section class="card logs" aria-labelledby="logTitle">
      <div class="row">
        <h2 id="logTitle">Log</h2>
        <div class="actions">
          <button id="copyLog" class="secondary compact" type="button">Copy log</button>
          <button id="clearLog" class="secondary compact" type="button">Clear</button>
        </div>
      </div>
      <pre id="log"></pre>
    </section>
  </main>
  <footer><span id="version"></span><code id="dataRoot"></code></footer>
`;


function element<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

function button(id: string): HTMLButtonElement {
  return element<HTMLButtonElement>(id);
}

function input(id: string): HTMLInputElement {
  return element<HTMLInputElement>(id);
}

let config: RelayConfig | null = null;
let status: HostStatus | null = null;
let caddy: CaddyStatus | null = null;
let actionPending = false;
let statusPending = false;
let caddyCheckPending = false;

function log(message: string) {
  const output = element("log");
  output.textContent += `[${new Date().toLocaleTimeString()}] ${message}\n`;
  output.scrollTop = output.scrollHeight;
}

function showNotice(message: string) {
  const notice = element("notice");
  notice.textContent = message;
  notice.hidden = !message;
}

function renderButtons() {
  const running = status?.running === true;
  const disabled = !config || actionPending;
  element<HTMLFieldSetElement>("configFields").disabled = disabled || running;
  element("settingsLocked").hidden = !running;
  for (const id of ["refreshStatus", "folder", "diagnostics", "copyConnection"]) {
    button(id).disabled = disabled;
  }
  button("prepare").disabled = disabled || running || !caddy?.installed;
  button("start").disabled = disabled || running || !caddy?.installed;
  button("stop").disabled = disabled || !running;
  button("checkCaddy").disabled = disabled || caddyCheckPending;
  button("downloadCaddy").textContent = caddy?.installed ? "Update Caddy" : "Download Caddy";
  button("downloadCaddy").disabled = disabled || running || caddyCheckPending
    || (!!caddy?.installed && caddy.latest !== null && !caddy.update_available);
}

function fillSettings(settings: RelayConfig) {
  config = settings;
  input("relay_key").value = settings.relay_key;
  input("relay_name").value = settings.relay_name;
  input("hostname").value = settings.hostname;
  input("manager_token").value = settings.manager_token;
  input("upnp").checked = settings.upnp;
  element<HTMLSelectElement>("mode").value = settings.mode;
  updateModeHint();
}

function readSettings(): RelayConfig {
  if (!config) throw new Error("Relay settings are unavailable.");
  return {
    ...config,
    relay_key: input("relay_key").value.trim(),
    relay_name: input("relay_name").value.trim(),
    hostname: input("hostname").value.trim(),
    manager_token: input("manager_token").value.trim(),
    upnp: input("upnp").checked,
    mode: element<HTMLSelectElement>("mode").value === "test" ? "test" : "production",
  };
}

function updateModeHint() {
  if (!config) return;
  const test = element<HTMLSelectElement>("mode").value === "test";
  const ports = test ? `${config.test_port_min}–${config.test_port_max}` : `${config.port_min}–${config.port_max}`;
  element("modeHint").textContent = test
    ? `Test uses HTTP ${config.test_http_port}, UDP ${config.test_udp_port} and game ports ${ports}.`
    : `Production uses HTTPS 443, UDP ${config.udp_port} and game ports ${ports}. Point the public hostname at this connection.`;
}

async function saveSettings() {
  fillSettings(await invoke<RelayConfig>("save_config", { config: readSettings() }));
}

async function perform(message: string, action: () => Promise<void>) {
  if (actionPending) return;
  actionPending = true;
  const busy = element("busy");
  busy.textContent = message;
  busy.hidden = false;
  showNotice("");
  renderButtons();
  try {
    await action();
  } catch (reason) {
    showNotice(String(reason));
    log(String(reason));
  } finally {
    actionPending = false;
    busy.hidden = true;
    renderButtons();
    void refreshStatus();
  }
}

function runCommand(command: string, message: string, save = false) {
  void perform(message, async () => {
    if (save) await saveSettings();
    const result = await invoke<ActionResponse>(command);
    result.lines.forEach(log);
    if (!result.ok) showNotice("The action did not complete. See the log for details.");
  });
}

async function refreshStatus() {
  if (!config || statusPending) return;
  statusPending = true;
  try {
    status = await invoke<HostStatus>("get_status");
    element("relayStatus").textContent = status.online ? "Running" : status.running ? "Services unavailable" : "Stopped";
    element("relayDot").className = `status-dot ${status.online ? "good" : status.running ? "warn" : ""}`;
    element("statusMode").textContent = status.mode === "test" ? "Test" : "Production";
    element("statusRooms").textContent = String(status.active_rooms);
    element("statusPublicIp").textContent = status.public_ip || "Unknown";
    element("statusUpnp").textContent = status.upnp_enabled ? (status.upnp_ok ? "Mapped" : "Not ready") : "Disabled";
    element("statusCaddy").textContent = status.caddy_ok ? "Online" : "Offline";
    element("statusManager").textContent = status.manager_ok ? "Online" : "Offline";
    element("statusNode").textContent = status.node_ok ? "Online" : "Offline";
    renderCaddyNotice();
  } catch {
    element("relayStatus").textContent = "Status unavailable";
  } finally {
    statusPending = false;
    renderButtons();
  }
}

function renderCaddyNotice() {
  if (!caddy) return;
  const notice = element("caddyNotice");
  if (caddy.update_available) {
    notice.textContent = `Caddy ${caddy.latest} is available.${status?.running ? " Stop the relay to update." : ""}`;
  } else {
    notice.textContent = caddy.message ?? (caddy.installed ? "" : "Download Caddy before preparing the relay.");
  }
  notice.hidden = !notice.textContent;
}

async function refreshCaddy() {
  if (!config || caddyCheckPending) return;
  caddyCheckPending = true;
  renderButtons();
  try {
    caddy = await invoke<CaddyStatus>("check_caddy");
    element("caddyVersions").textContent = `Installed · ${caddy.installed ?? "Not installed"}   /   Latest stable · ${caddy.latest ?? "Unavailable"}`;
    renderCaddyNotice();
  } catch (reason) {
    const notice = element("caddyNotice");
    notice.textContent = String(reason);
    notice.hidden = false;
  } finally {
    caddyCheckPending = false;
    renderButtons();
  }
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.className = "clipboard";
    document.body.append(field);
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    if (!copied) throw new Error("Could not copy to the clipboard.");
  }
}

function wireCopy(id: string, getText: () => string, success: string) {
  button(id).addEventListener("click", () => {
    try {
      const text = getText();
      if (text) void copyText(text).then(() => log(success)).catch(reason => showNotice(String(reason)));
    } catch (reason) {
      showNotice(String(reason));
    }
  });
}

function applyTheme(theme: "dark" | "light") {
  document.documentElement.dataset.theme = theme;
  button("theme").textContent = theme === "dark" ? "☀ Light" : "☾ Dark";
}
applyTheme(localStorage.getItem("relay-host-theme") === "light" ? "light" : "dark");
button("theme").addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("relay-host-theme", theme);
  applyTheme(theme);
});

element("mode").addEventListener("change", updateModeHint);
button("save").addEventListener("click", () => void perform("Saving settings…", async () => {
  await saveSettings();
  log("Settings saved.");
}));
button("prepare").addEventListener("click", () => runCommand("prepare_host", "Preparing Relay Host…", true));
button("start").addEventListener("click", () => runCommand("start_relay", "Starting relay…", true));
button("stop").addEventListener("click", () => runCommand("stop_relay", "Stopping relay…"));
button("diagnostics").addEventListener("click", () => runCommand("diagnostics", "Checking relay configuration…"));
button("folder").addEventListener("click", () => void invoke("open_root").catch(reason => showNotice(String(reason))));
button("refreshStatus").addEventListener("click", () => void refreshStatus());
button("checkCaddy").addEventListener("click", () => void refreshCaddy());
button("downloadCaddy").addEventListener("click", () => void perform("Downloading and verifying Caddy…", async () => {
  const result = await invoke<ActionResponse>("download_caddy");
  result.lines.forEach(log);
  await refreshCaddy();
}));
button("toggleToken").addEventListener("click", () => {
  const token = input("manager_token");
  const show = token.type === "password";
  token.type = show ? "text" : "password";
  button("toggleToken").textContent = show ? "Hide" : "Show";
});
button("regenerateToken").addEventListener("click", () => {
  if (!window.confirm("Generate a new manager token? Your network administrator will need the new token.")) return;
  void perform("Generating manager token…", async () => {
    input("manager_token").value = await invoke<string>("generate_token");
    await saveSettings();
    log("Manager token regenerated.");
  });
});
wireCopy("copyToken", () => input("manager_token").value, "Manager token copied.");
wireCopy("copyConnection", () => {
  const c = config!;
  const test = c.mode === "test";
  return [
    "Relay Host connection details",
    `Relay key: ${c.relay_key}${test ? "-test" : ""}`,
    `Public hostname: ${c.hostname}`,
    `Relay name: ${c.relay_name}`,
    `Mode: ${c.mode}`,
    `Public IP: ${status?.public_ip || "Unknown"}`,
    `UDP port: ${test ? c.test_udp_port : c.udp_port}`,
    `Game ports: ${test ? `${c.test_port_min}–${c.test_port_max}` : `${c.port_min}–${c.port_max}`}`,
    `Manager token: ${c.manager_token}`,
  ].join("\n");
}, "Connection details copied. Share them privately.");
wireCopy("copyLog", () => element("log").textContent ?? "", "Log copied.");
button("clearLog").addEventListener("click", () => { element("log").textContent = ""; });

renderButtons();
void (async () => {
  try {
    const init = await invoke<InitResponse>("initialize");
    element("version").textContent = `Relay Host ${init.version}`;
    element("dataRoot").textContent = init.root;
    fillSettings(init.config);
    log(`Opened ${init.installed ? "installed" : "portable"} Relay Host.`);
    if (init.data_backup) {
      const message = `Windows permissions were repaired. Previous files are in ${init.data_backup}. Set up the new data folder before starting the relay.`;
      showNotice(message);
      log(message);
    }
    renderButtons();
    void refreshCaddy();
    await refreshStatus();
    window.setInterval(() => { if (!actionPending) void refreshStatus(); }, 4000);
    window.setInterval(() => { if (!actionPending) void refreshCaddy(); }, 60 * 60 * 1000);
  } catch (reason) {
    element("relayStatus").textContent = "Status unavailable";
    showNotice(String(reason));
    log(String(reason));
  }
})();
