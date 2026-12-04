export type ServerArgumentPreset = { id: string; name: string; arguments: string };
export type ServerPresetConfig = {
  direct_server_argument_presets?: Record<string, ServerArgumentPreset[]>;
  direct_server_argument_preset?: Record<string, string>;
};

/** Named sets are scoped to one game. The existing arguments field remains the launch source. */
export function attachServerPresets(
  input: HTMLInputElement, getKey: () => string, getConfig: () => ServerPresetConfig,
  persist: () => Promise<void>, report: (message: string) => void,
  contexts: HTMLElement[] = [],
) {
  const row = document.createElement("div"); row.className = "server-preset-row";
  const select = document.createElement("select"); select.setAttribute("aria-label", "Saved server arguments");
  const add = document.createElement("button"); add.type = "button"; add.className = "secondary small"; add.textContent = "+"; add.setAttribute("aria-label", "Add server argument preset");
  const save = document.createElement("button"); save.type = "button"; save.className = "secondary small"; save.textContent = "Save";
  const remove = document.createElement("button"); remove.type = "button"; remove.className = "secondary small"; remove.textContent = "Remove";
  row.append(add, save, remove);
  const field = input.closest("label");
  if (field) { field.before(row); field.after(select); }
  else { input.before(row); input.after(select); }
  select.className = "server-preset-select";
  const dialog = document.createElement("dialog"); dialog.className = "preset-dialog";
  dialog.innerHTML = `<form><h3>Save server arguments</h3><label>Preset name<input required maxlength="80" autocomplete="off" placeholder="Example: Cooperative — mission pack"></label><p class="dialog-error" role="alert"></p><div class="button-row"><button type="submit">Add preset</button><button type="button" class="secondary">Cancel</button></div></form>`;
  row.append(dialog);
  const name = dialog.querySelector("input")!, error = dialog.querySelector<HTMLElement>("[role=alert]")!;
  let busy = false;
  const presets = () => getConfig().direct_server_argument_presets?.[getKey()] || [];
  function refresh() {
    const selected = getConfig().direct_server_argument_preset?.[getKey()] || "";
    select.replaceChildren(new Option("Custom arguments", ""), ...presets().map(p => new Option(p.name + (p.id === selected && input.value !== p.arguments ? " (modified)" : ""), p.id)));
    select.value = presets().some(p => p.id === selected) ? selected : "";
    select.disabled = add.disabled = busy || input.disabled;
    save.disabled = remove.disabled = busy || input.disabled || !select.value;
  }
  async function update(change: () => void) {
    if (busy) return;
    busy = true;
    const cfg = getConfig();
    const backup = structuredClone({presets:cfg.direct_server_argument_presets || {}, selected:cfg.direct_server_argument_preset || {}});
    try { change(); refresh(); await persist(); }
    catch (reason) {
      // Config setters may replace the object while persistence is in flight.
      Object.assign(getConfig(), {direct_server_argument_presets:backup.presets, direct_server_argument_preset:backup.selected});
      report(`Server argument preset was not saved: ${reason}`);
      throw reason;
    } finally { busy = false; refresh(); }
  }
  select.addEventListener("change", () => {
    const key = getKey(), id = select.value, preset = presets().find(p => p.id === id);
    const previous = input.value;
    if (preset) input.value = preset.arguments;
    void update(() => {
      const cfg = getConfig(); cfg.direct_server_argument_preset = {...cfg.direct_server_argument_preset, [key]:id};
    }).catch(() => { input.value = previous; });
  });
  add.addEventListener("click", () => { if (busy) return; name.value = ""; error.textContent = ""; dialog.showModal(); name.focus(); });
  dialog.querySelector<HTMLButtonElement>("button[type=button]")!.addEventListener("click", () => dialog.close());
  dialog.querySelector("form")!.addEventListener("submit", event => {
    event.preventDefault(); const label = name.value.trim(), key = getKey(), args = input.value;
    if (!label) { name.focus(); return; }
    if (presets().length >= 50) { error.textContent = "This game already has 50 presets."; return; }
    if (presets().some(p => p.name.toLocaleLowerCase() === label.toLocaleLowerCase())) { error.textContent = "Choose a different preset name."; return; }
    const id = crypto.randomUUID();
    void update(() => {
      const cfg = getConfig(); cfg.direct_server_argument_presets = {...cfg.direct_server_argument_presets, [key]:[...presets(), {id,name:label,arguments:args}]};
      cfg.direct_server_argument_preset = {...cfg.direct_server_argument_preset, [key]:id};
    }).then(() => dialog.close()).catch(reason => { error.textContent = `Could not save: ${reason}`; });
  });
  save.addEventListener("click", () => {
    const key = getKey(), id = select.value, args = input.value;
    void update(() => { const cfg = getConfig(); cfg.direct_server_argument_presets = {...cfg.direct_server_argument_presets, [key]:presets().map(p => p.id === id ? {...p, arguments:args} : p)}; }).catch(() => {});
  });
  remove.addEventListener("click", () => {
    const key = getKey(), id = select.value;
    void update(() => {
      const cfg = getConfig(); cfg.direct_server_argument_presets = {...cfg.direct_server_argument_presets, [key]:presets().filter(p => p.id !== id)};
      cfg.direct_server_argument_preset = {...cfg.direct_server_argument_preset, [key]:""};
    }).catch(() => {});
  });
  input.addEventListener("input", refresh);
  for (const element of contexts) element.addEventListener("change", refresh);
  new MutationObserver(refresh).observe(input, {attributes:true, attributeFilter:["disabled"]});
  window.addEventListener("gnh-config-loaded", refresh);
  refresh();
  return {refresh};
}
