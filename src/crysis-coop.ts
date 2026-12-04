// Crysis Coop uses its native code UI. Only the local socket endpoint changes;
// every remote game datagram is carried by the existing GNH TCP session.
export const CRYSIS_COOP_HOST_PORT = 64287;
export const CRYSIS_COOP_TUNNEL_PORT = 64288;
export const CRYSIS_COOP_JOIN_PORT = 64289;
export function crysisCoopArguments(args: string[], role: "host" | "join"): string[] {
  const protectedOptions = new Set(["+coop_relay", "+coop_relay_enable", "+coop_direct", "+coop_cloud"]);
  const result: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (protectedOptions.has(args[i].toLowerCase())) {
      if (i + 1 < args.length && !/^[+-]/.test(args[i + 1])) i++;
    } else result.push(args[i]);
  }
  if (!result.some(arg => arg.toLowerCase() === "-mod")) result.unshift("-mod", "Coop");
  if (!result.some(arg => /^-dx(9|10)$/i.test(arg))) result.push("-dx9");
  result.push("+coop_relay_enable", "1", "+coop_direct", "0", "+coop_cloud", "0",
    "+coop_relay", `ws://127.0.0.1:${role === "host" ? CRYSIS_COOP_HOST_PORT : CRYSIS_COOP_JOIN_PORT}/`);
  return result;
}
