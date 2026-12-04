// Read-only Windows diagnostics. Never changes SAC, Defender or App Control.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const PROJECT = path.resolve(__dirname, "..");
const LOG = path.join(PROJECT, "build-security.log");
const STATE = path.join(PROJECT, ".gnh-build-start.json");

function append(message) {
  try { fs.appendFileSync(LOG, message + "\n", "utf8"); } catch {}
}

function parseSacState(stdout) {
  try {
    const output = JSON.parse(stdout.replace(/^\uFEFF/, ""));
    const policies = output.Policies || output.policies;
    if (!Array.isArray(policies)) return "unavailable";
    const active = policies.find((policy) => {
      const name = policy.FriendlyName || policy.Friendlyname || policy["Friendly Name"];
      const id = String(policy.PolicyID || policy.PolicyId || policy.PolicyGUID || "").replace(/[{}]/g, "").toLowerCase();
      const enforced = policy.IsEnforced ?? policy.IsCurrentlyEnforced ?? policy["Is Currently Enforced"];
      return (name === "VerifiedAndReputableDesktop" || id === "0283ac0f-fff1-49ae-ada1-8a933130cad6") &&
        (enforced === true || enforced === "true" || enforced === 1);
    });
    return active ? "enforced" : "not-enforced";
  } catch { return "unavailable"; }
}

function sacState(run = spawnSync) {
  if (process.platform !== "win32") return "unavailable";
  const ciTool = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "CiTool.exe");
  const result = run(ciTool, ["-lp", "-json"], {
    encoding: "utf8", input: "\n", timeout: 10000, windowsHide: true, maxBuffer: 2 * 1024 * 1024,
  });
  return result.error || result.status !== 0 ? "unavailable" : parseSacState(result.stdout);
}

function start() {
  const since = Date.now();
  fs.writeFileSync(STATE, JSON.stringify({ since }));
  fs.writeFileSync(LOG, "GNH build security diagnostics\nStarted: " + new Date(since).toISOString() + "\n");
  const state = sacState();
  append("Smart App Control: " + state);
  if (state === "enforced") {
    console.log("Smart App Control is active. Locally generated Rust EXE/DLL files may be blocked.");
    console.log("The build will continue; any Windows policy blocks will be recorded in build-security.log.");
  }
}

function failure(stage, since = null, run = spawnSync) {
  append("\nBuild stage failed: " + stage);
  if (process.platform !== "win32") return;
  if (!since) {
    try { since = JSON.parse(fs.readFileSync(STATE, "utf8")).since; } catch {}
  }
  if (!Number.isFinite(since) || since < Date.now() - 24 * 60 * 60 * 1000) since = Date.now() - 15 * 60 * 1000;
  const script = [
    "$ErrorActionPreference='Stop'",
    "[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)",
    "$since=[DateTimeOffset]::FromUnixTimeMilliseconds([long]$env:GNH_DIAGNOSTIC_SINCE).LocalDateTime",
    "$events=@(Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-CodeIntegrity/Operational';Id=3077,3033;StartTime=$since} -MaxEvents 20 -ErrorAction SilentlyContinue)",
    "$events | Select-Object @{Name='Time';Expression={$_.TimeCreated.ToString('o')}},Id,Message | ConvertTo-Json -Depth 3 -Compress",
  ].join("; ");
  const powershell = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const result = run(powershell, ["-NoProfile", "-NonInteractive", "-Command", script], {
    encoding: "utf8", windowsHide: true, timeout: 15000, maxBuffer: 2 * 1024 * 1024,
    env: { ...process.env, GNH_DIAGNOSTIC_SINCE: String(Math.trunc(since)) },
  });
  if (result.error || result.status !== 0) {
    append("Could not read Code Integrity events: " + (result.error?.message || result.stderr || "unknown error"));
    console.error("Build failed. Windows diagnostics could not be read; see build-security.log.");
    return;
  }
  let events;
  try { events = JSON.parse(result.stdout.replace(/^\uFEFF/, "") || "[]"); }
  catch { append("Unparsed Windows event output:\n" + result.stdout); return; }
  events = Array.isArray(events) ? events : [events];
  const relevant = events.filter((event) => typeof event?.Message === "string" &&
    (event.Message.toLowerCase().includes(PROJECT.toLowerCase()) || /rustc|cargo|build.script.build|displaydoc/i.test(event.Message)));
  if (!relevant.length) {
    append("No matching Code Integrity block was recorded during this build.");
    return;
  }
  for (const event of relevant) append(event.Time + " event " + event.Id + "\n" + event.Message);
  console.error("\nWINDOWS APP CONTROL BLOCK DETECTED during " + stage + ".");
  console.error("The compiler may report E0463 even when the dependency is declared.");
  console.error("Exact blocked file(s), process and policy: " + LOG);
  console.error("No Windows security settings were changed.");
}

if (require.main === module) {
  try {
    if (process.argv[2] === "start") start();
    else if (process.argv[2] === "failure") failure("GNH installer");
    else console.log("Usage: node tools/build-security.cjs start|failure");
  } catch (error) { console.error("Build diagnostics: " + error.message); }
}

module.exports = { start, failure, sacState, parseSacState };
