const { spawnSync } = require("node:child_process");
const { cpSync, mkdirSync, rmSync, writeFileSync, readFileSync } = require("node:fs");
const path = require("node:path");
const cache = require("./relay-host-build-cache.cjs");
const security = require("./build-security.cjs");

const payloadFiles = [
  "notices/DOSBox-AUTHORS.txt",
  "notices/DOSBox-COPYING.txt",
  "notices/LICENSE.txt",
  "notices/PRIVACY.md",
  "notices/SDL-COPYING.txt",
  "notices/SDL_net-COPYING.txt",
  "notices/THIRD_PARTY.md",
  "caddy/Caddyfile.template",
  "caddy/Caddyfile.test.template",
  "pcem-relay/package.json",
  "pcem-relay/package-lock.json",
  "pcem-relay/pcem-relay-server.js",
  "pcem-relay/room-lookup.js",
  "relay/relay_manager.py",
  "relay/upnp_igd.py",
  "dosbox/DOSBox.exe",
  "dosbox/SDL.dll",
  "dosbox/SDL_net.dll",
  "dosbox/IPXServer.conf",
  "dosbox/README.txt",
];

function buildRelayHost(options = {}) {
  const project = options.project || path.resolve(__dirname, "..");
  const platform = options.platform || process.platform;
  const env = options.env || process.env;
  const run = options.run || spawnSync;
  const diagnose = options.diagnose || security.failure;
  const log = options.log || console.log;
  const host = path.join(project, "relay-host");
  const cargoTarget = path.join(host, "src-tauri", "target");
  const staging = path.join(project, "src-tauri", "windows", "relay-host-bundle");
  const cli = path.join(project, "node_modules", "@tauri-apps", "cli", "tauri.js");
  if (platform !== "win32") throw new Error("Relay Host is bundled by the Windows x64 installer build.");
  const since = Date.now();
  const version = run(env.RUSTC || "rustc", ["-vV"], { encoding: "utf8", env, windowsHide: true, timeout: 15000 });
  let input = null;
  if (!version.error && version.status === 0) {
    try { input = cache.fingerprint(project, version.stdout, env); }
    catch (error) { log("Relay Host build cache unavailable: " + error.message); }
  }
  let binary = env.GNH_REBUILD_RELAY_HOST === "1" ? null : cache.cachedBinary(project, input);
  const reused = !!binary;
  if (reused) {
    log("Relay Host inputs and executable hash are unchanged; reusing the previous local build (SHA-256 matched).");
  } else {
    const build = run(process.execPath, [cli, "build", "--no-bundle", "--target", cache.TARGET, "--", "--locked"], {
      cwd: host, env: { ...env, CARGO_TARGET_DIR: cargoTarget }, stdio: "inherit",
    });
    if (build.error || build.status !== 0) {
      try { diagnose("Relay Host", since); } catch (error) { log("Windows diagnostics: " + error.message); }
      if (build.error) throw build.error;
      return build.status || 1;
    }
    binary = readFileSync(path.join(cargoTarget, cache.TARGET, "release", "siljo-relay-host.exe"));
    if (!cache.windowsX64Executable(binary)) throw new Error("Relay Host output is not a valid Windows x64 executable.");
  }
  // Always refresh payloads, including after a cache hit. Keep the binary in
  // memory while staging is recreated, and never fall back after a failed build.
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  writeFileSync(path.join(staging, "RelayHost.exe"), binary);
  for (const relative of payloadFiles) {
    const destination = path.join(staging, "payload", relative);
    mkdirSync(path.dirname(destination), { recursive: true });
    cpSync(path.join(host, "payload", relative), destination);
  }
  writeFileSync(path.join(staging, "installed.txt"), "GNH Relay Host\n");
  if (!reused && input) {
    try {
      if (cache.fingerprint(project, version.stdout, env) === input) cache.save(project, input, binary);
      else log("Relay Host inputs changed during compilation; a cache record was not saved.");
    } catch (error) {
      log("Relay Host built successfully; optional build cache could not be saved: " + error.message);
    }
  }
  return 0;
}

if (require.main === module) {
  try { process.exitCode = buildRelayHost(); }
  catch (error) { console.error("Relay Host build failed: " + error.message); process.exitCode = 1; }
}
module.exports = { buildRelayHost, payloadFiles };
