import { defineConfig } from "vite";

// @ts-expect-error process is a nodejs global
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(async () => ({

  // Preserve the single profile source used by the catalog audits. Split the
  // typed catalog into its own cacheable production module before transpiling.
  plugins: [(() => {
    const id = "virtual:gnh-catalog.ts";
    let catalog = "";
    return {
      name: "gnh-catalog",
      enforce: "pre" as const,
      apply: "build" as const,
      resolveId(source: string) { if (source === id) return "/@gnh-catalog.ts"; },
      load(source: string) { if (source === "/@gnh-catalog.ts") return catalog; },
      transform(code: string, file: string) {
        if (!file.endsWith("/src/main.ts")) return;
        const start = code.indexOf("const udp = (");
        const end = code.indexOf("let config: AppConfig =", start);
        if (start < 0 || end < 0) throw Error("GNH catalog boundaries missing");
        const names = "directProfiles, gameDescriptions, upnpOffProfiles, isRoadRashProfile";
        catalog = code.slice(start, end) + "\nexport { " + names + " };";
        return code.slice(0,start) + 'import { ' + names + ' } from "' + id + '";\n' + code.slice(end);
      },
    };
  })()],
  build: {
    rollupOptions: {
      output: { manualChunks(id: string) { if (id.endsWith("gnh-catalog.ts")) return "game-catalog"; } },
    },
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
