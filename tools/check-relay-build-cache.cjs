const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { buildRelayHost, payloadFiles } = require("./build-relay-host.cjs");
const cache = require("./relay-host-build-cache.cjs");
const { parseSacState } = require("./build-security.cjs");

const root = fs.mkdtempSync(path.join(os.tmpdir(), "gnh-relay-cache-"));
let checks = 0;
const check = (test) => { test(); checks += 1; };
function write(file, data) {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, data);
}
function executable(n) {
  const bytes = Buffer.alloc(256);
  bytes.writeUInt16LE(0x5a4d);
  bytes.writeUInt32LE(0x80, 0x3c);
  bytes.writeUInt32LE(0x4550, 0x80);
  bytes.writeUInt16LE(0x8664, 0x84);
  bytes.writeUInt16LE(0x22, 0x96);
  bytes.writeUInt16LE(0x20b, 0x98);
  bytes[0xf0] = n;
  return bytes;
}
try {
  write("relay-host/src-tauri/Cargo.toml", "[package]\nname='host'\nversion='1.0.0'\n");
  write("relay-host/src-tauri/Cargo.lock", "locked dependencies");
  write("relay-host/src-tauri/src/main.rs", "fn main() {}");
  write("relay-host/src/main.ts", "console.log('relay');");
  write("relay-host/src/data/settings.json", '{"a":1}');
  write("relay-host/tauri.conf.json", "{}");
  write("tools/build-relay-host.cjs", "pipeline");
  write("tools/relay-host-build-cache.cjs", "cache schema");
  write("package.json", '{"version":"0.7.112","devDependencies":{"vite":"6"}}');
  write("package-lock.json", '{"version":"0.7.112","packages":{"":{"version":"0.7.112"},"node_modules/vite":{"version":"6.4.5"}}}');
  for (const relative of payloadFiles) write("relay-host/payload/" + relative, "payload " + relative);
  let builds = 0;
  let failed = false;
  let diagnostics = 0;
  const options = {
    project: root, platform: "win32", env: {}, log() {},
    diagnose() { diagnostics += 1; },
    run(program, args, opts) {
      if (program === "rustc") return { status: 0, stdout: "rustc fixture version\n" };
      assert.equal(opts.cwd, path.join(root, "relay-host"));
      assert.deepEqual(args.slice(1), ["build", "--no-bundle", "--target", cache.TARGET, "--", "--locked"]);
      builds += 1;
      if (failed) return { status: 17 };
      write("relay-host/src-tauri/target/" + cache.TARGET + "/release/siljo-relay-host.exe", executable(builds));
      return { status: 0 };
    },
  };
  const binary = path.join(root, "src-tauri/windows/relay-host-bundle/RelayHost.exe");
  check(() => { assert.equal(buildRelayHost(options), 0); assert.equal(builds, 1); });
  check(() => { assert.equal(buildRelayHost(options), 0); assert.equal(builds, 1); });
  // Cache hits still refresh installer payloads.
  fs.rmSync(path.join(root, "src-tauri/windows/relay-host-bundle/payload"), { recursive: true });
  check(() => {
    assert.equal(buildRelayHost(options), 0); assert.equal(builds, 1);
    assert.equal(fs.readFileSync(path.join(root, "src-tauri/windows/relay-host-bundle/payload/relay/upnp_igd.py"), "utf8"), "payload relay/upnp_igd.py");
  });
  write("package.json", '{"version":"0.7.113","devDependencies":{"vite":"6"}}');
  write("package-lock.json", '{"version":"0.7.113","packages":{"":{"version":"0.7.113"},"node_modules/vite":{"version":"6.4.5"}}}');
  check(() => { buildRelayHost(options); assert.equal(builds, 1, "GNH version alone rebuilt Relay Host"); });
  for (const relative of ["relay-host/src-tauri/src/main.rs", "relay-host/src/main.ts", "relay-host/src/data/settings.json", "relay-host/src-tauri/Cargo.lock", "relay-host/payload/relay/relay_manager.py"]) {
    fs.appendFileSync(path.join(root, relative), "\nchanged");
    check(() => { const before = builds; buildRelayHost(options); assert.equal(builds, before + 1, relative); });
  }
  check(() => { buildRelayHost({ ...options, env: { RUSTFLAGS: "-C opt-level=2" } }); assert.equal(builds, 7); });
  check(() => { buildRelayHost(options); assert.equal(builds, 8); });
  check(() => { buildRelayHost({ ...options, env: { GNH_REBUILD_RELAY_HOST: "1" } }); assert.equal(builds, 9); });
  fs.appendFileSync(binary, "tampered");
  check(() => { buildRelayHost(options); assert.equal(builds, 10, "modified executable was reused"); });
  fs.rmSync(binary);
  check(() => { buildRelayHost(options); assert.equal(builds, 11); });
  write("relay-host/.gnh-build-cache.json", "broken JSON");
  check(() => { buildRelayHost(options); assert.equal(builds, 12); });
  const beforeFailure = fs.readFileSync(binary);
  write("relay-host/src-tauri/Cargo.lock", "a new dependency");
  failed = true;
  check(() => {
    assert.equal(buildRelayHost(options), 17, "failed compilation silently fell back to old executable");
    assert.equal(diagnostics, 1);
    assert.deepEqual(fs.readFileSync(binary), beforeFailure, "failed build changed installer staging");
  });
  failed = false;
  const record = path.join(root, "relay-host/.gnh-build-cache.json");
  fs.rmSync(record);
  fs.mkdirSync(record);
  check(() => { assert.equal(buildRelayHost(options), 0, "optional cache write failure broke a valid build"); });
  check(() => { assert.throws(() => buildRelayHost({ ...options, platform: "linux" }), /Windows/); });
  check(() => { assert.equal(cache.windowsX64Executable(Buffer.from("not a PE")), false); });
  check(() => { const x86 = executable(1); x86.writeUInt16LE(0x14c, 0x84); assert.equal(cache.windowsX64Executable(x86), false); });
  check(() => { const dll = executable(1); dll.writeUInt16LE(0x2022, 0x96); assert.equal(cache.windowsX64Executable(dll), false); });
  check(() => { assert.equal(parseSacState(JSON.stringify({ Policies: [{ FriendlyName: "VerifiedAndReputableDesktop", IsEnforced: true }] })), "enforced"); });
  check(() => { assert.equal(parseSacState(JSON.stringify({ Policies: [{ FriendlyName: "VerifiedAndReputableDesktop", IsEnforced: false }, { FriendlyName: "VerifiedAndReputableDesktopEvaluation", IsEnforced: true }] })), "not-enforced"); });
  check(() => { assert.equal(parseSacState(JSON.stringify({ policies: [{ PolicyID: "{0283AC0F-FFF1-49AE-ADA1-8A933130CAD6}", IsCurrentlyEnforced: true }] })), "enforced"); });
  check(() => { assert.equal(parseSacState("{}"), "unavailable"); });
  check(() => { assert.equal(parseSacState("invalid JSON"), "unavailable"); });
  console.log("PASS: " + checks + " build-cache and SAC diagnostics checks.");
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
