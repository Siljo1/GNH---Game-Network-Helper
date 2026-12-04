export type ScreenMirrorPhase = "registered" | "starting" | "viewer" | "ready" | "closing" | "closed" | "close_failed" | "failed" | "exited";
export type ScreenMirrorState = { session_id: number; code: string; game_key: string; role: "host" | "join"; phase: ScreenMirrorPhase; };
export type ScreenMirrorEvent = ScreenMirrorState & { message: string; };
const terminal = new Set<ScreenMirrorPhase>(["closed", "close_failed", "exited"]);
export function applyScreenMirrorEvent(current: ScreenMirrorState | null, event: ScreenMirrorEvent): ScreenMirrorState | null {
  if (!current || event.session_id !== current.session_id || event.code !== current.code
      || event.game_key !== current.game_key || event.role !== current.role || terminal.has(current.phase)) return current;
  // A late readiness message cannot resurrect an exited/failed launch.
  if ((current.phase === "closing" || current.phase === "failed")
      && event.phase !== "closed" && event.phase !== "close_failed") return current;
  const valid = new Set<ScreenMirrorPhase>(["starting", "viewer", "ready", "closing", "closed", "close_failed", "failed", "exited"]);
  if (!valid.has(event.phase)) return current;
  if (event.phase === "ready" && current.role !== "host") return current;
  if (event.phase === "viewer" && current.role !== "join") return current;
  return { session_id: current.session_id, code: current.code, game_key: current.game_key, role: current.role, phase: event.phase };
}
