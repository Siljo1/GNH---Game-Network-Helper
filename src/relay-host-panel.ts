import { invoke } from "@tauri-apps/api/core";

type LocalRelayHostStatus = {
  online: boolean;
  active_rooms: number;
  mode: string;
};

export async function initRelayHostPanel() {
  const available = await invoke<boolean>("relay_host_installed").catch(() => false);
  if (!available) return;

  const button = document.querySelector<HTMLButtonElement>("#relayHostPanelBtn")!;
  const panel = document.createElement("dialog");
  panel.className = "relay-host-panel";
  panel.setAttribute("aria-labelledby", "relayHostPanelTitle");
  panel.innerHTML = `
    <div class="row">
      <h2 id="relayHostPanelTitle">Relay Host</h2>
      <form method="dialog"><button class="secondary small" aria-label="Close Relay Host panel">Close</button></form>
    </div>
    <p id="relayHostPanelStatus" class="status-pill" role="status">Checking…</p>
    <p class="muted" id="relayHostPanelRooms"></p>
    <div class="button-row">
      <button id="relayHostOpenBtn" type="button">Open Relay Host</button>
      <button id="relayHostRefreshBtn" class="secondary" type="button">Refresh</button>
    </div>
    <p class="dialog-error" id="relayHostPanelError" role="alert"></p>`;
  document.body.append(panel);

  const state = panel.querySelector<HTMLElement>("#relayHostPanelStatus")!;
  const rooms = panel.querySelector<HTMLElement>("#relayHostPanelRooms")!;
  const error = panel.querySelector<HTMLElement>("#relayHostPanelError")!;
  const refreshButton = panel.querySelector<HTMLButtonElement>("#relayHostRefreshBtn")!;

  async function refresh() {
    if (refreshButton.disabled) return;
    refreshButton.disabled = true;
    try {
      const status = await invoke<LocalRelayHostStatus | null>("get_local_relay_host_status");
      state.textContent = !status ? "Stopped" : status.online ? "Running" : "Services starting or unavailable";
      state.className = `status-pill ${status?.online ? "ok" : "warn"}`;
      rooms.textContent = status
        ? `${status.active_rooms} active ${status.active_rooms === 1 ? "room" : "rooms"} · ${status.mode === "test" ? "Test" : "Production"}`
        : "";
    } catch {
      state.textContent = "Status unavailable";
      state.className = "status-pill warn";
      rooms.textContent = "";
    } finally {
      refreshButton.disabled = false;
    }
  }

  button.addEventListener("click", () => {
    error.textContent = "";
    panel.showModal();
    void refresh();
  });
  refreshButton.addEventListener("click", () => void refresh());
  panel.querySelector("#relayHostOpenBtn")!.addEventListener("click", async () => {
    try {
      await invoke("open_relay_host");
      error.textContent = "";
    } catch (reason) {
      error.textContent = String(reason);
    }
  });
  button.hidden = false;
}
