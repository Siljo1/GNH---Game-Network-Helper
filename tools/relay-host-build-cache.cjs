const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const SCHEMA = 1;
const CACHE_NAME = ".gnh-build-cache.json";
const TARGET = "x86_64-pc-windows-msvc";
const OMIT = new Set(["node_modules", "target", "dist", ".git"]);
const digest = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");

function fingerprint(project, toolchain, env = process.env) {
  const hash = crypto.createHash("sha256");
  const add = (name, value) => {
    const data = Buffer.isBuffer(value) ? value : Buffer.from(value);
    hash.update(JSON.stringify([name, data.length]) + "\n").update(data);
  };
  add("schema", String(SCHEMA));
  add("target", TARGET);
  add("rustc", toolchain);
  add("node", process.versions.node);
  for (const key of Object.keys(env).sort()) {
    if (/^(RUSTFLAGS|CARGO_ENCODED_RUSTFLAGS|RUSTC|RUSTC_WRAPPER|RUSTC_WORKSPACE_WRAPPER|RUSTUP_TOOLCHAIN|VCToolsVersion|WindowsSDKVersion|CARGO_PROFILE_.+|CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_.+)$/.test(key)) {
      add("environment:" + key, String(env[key]));
    }
  }
  function visit(relative) {
    const absolute = path.join(project, relative);
    const info = fs.lstatSync(absolute);
    // A symlink can point outside the input tree; don't claim a cache hit.
    if (info.isSymbolicLink()) throw new Error("Relay Host build input is a symlink: " + relative);
    if (info.isDirectory()) {
      for (const entry of fs.readdirSync(absolute).sort()) {
        if (!(relative === "relay-host" && entry === "data") && !(relative === path.join("relay-host", "src-tauri") && entry === "gen") && !OMIT.has(entry) && entry !== CACHE_NAME && entry !== CACHE_NAME + ".tmp") {
          visit(path.join(relative, entry));
        }
      }
    } else if (info.isFile()) {
      add(relative.split(path.sep).join("/"), fs.readFileSync(absolute));
    }
  }
  visit("relay-host");
  if (fs.existsSync(path.join(project, "shared"))) visit("shared");
  for (const name of ["tools/build-relay-host.cjs", "tools/relay-host-build-cache.cjs", ".cargo/config.toml"]) {
    if (fs.existsSync(path.join(project, name))) visit(name);
  }
  for (const name of ["package.json", "package-lock.json"]) {
    const value = JSON.parse(fs.readFileSync(path.join(project, name), "utf8"));
    // Changing the GNH release number alone doesn't change Relay Host.
    delete value.version;
    if (value.packages && value.packages[""]) delete value.packages[""].version;
    add(name, JSON.stringify(value));
  }
  return hash.digest("hex");
}

function windowsX64Executable(bytes) {
  if (bytes.length < 64 || bytes.readUInt16LE(0) !== 0x5a4d) return false;
  const pe = bytes.readUInt32LE(0x3c);
  return pe >= 64 && pe + 26 <= bytes.length &&
    bytes.readUInt32LE(pe) === 0x00004550 && bytes.readUInt16LE(pe + 4) === 0x8664 &&
    bytes.readUInt16LE(pe + 24) === 0x20b &&
    (bytes.readUInt16LE(pe + 22) & 0x2002) === 0x0002;
}

function cachedBinary(project, input) {
  if (!input) return null;
  try {
    const record = JSON.parse(fs.readFileSync(path.join(project, "relay-host", CACHE_NAME), "utf8"));
    if (record.schema !== SCHEMA || record.target !== TARGET || record.input !== input) return null;
    const bytes = fs.readFileSync(path.join(project, "src-tauri/windows/relay-host-bundle/RelayHost.exe"));
    if (!windowsX64Executable(bytes) || bytes.length !== record.bytes || digest(bytes) !== record.sha256) return null;
    return bytes;
  } catch {
    return null;
  }
}

function save(project, input, bytes) {
  if (!input || !windowsX64Executable(bytes)) return false;
  const file = path.join(project, "relay-host", CACHE_NAME);
  const record = { schema: SCHEMA, target: TARGET, input, bytes: bytes.length, sha256: digest(bytes) };
  fs.writeFileSync(file + ".tmp", JSON.stringify(record, null, 2) + "\n");
  fs.renameSync(file + ".tmp", file);
  return true;
}

module.exports = { TARGET, fingerprint, cachedBinary, save, windowsX64Executable };
