export const chatOverlayProfiles = new Set([
  "atomic_bomberman", "age_of_empires2", "red_alert2", "red_alert2_yuri",
  "diablo1", "devilutionx", "diablo2", "diablo_first_person", "star_wars_gb",
  "star_wars_gb_clone_campaigns", "dune2000",
]);

export function chatOverlayRequest(mode: string, profile: string, running: boolean,
  enabled: boolean, room: string, nick: string) {
  if (!running || !enabled || !["direct_game", "ipxwrapper"].includes(mode)
      || !chatOverlayProfiles.has(profile)) return null;
  const code = room.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) return null;
  return { profile, room: code, nick: nick.trim() };
}
