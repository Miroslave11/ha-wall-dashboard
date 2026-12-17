/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import pkg from "./package.json" with { type: "json" };

/** Verze aplikace z package.json (npm version …) – v aplikaci jako __APP_VERSION__. */
const APP_VERSION = pkg.version;

export default defineConfig(({ mode }) => {
  // Immich při vývoji: stejná proxy jako v nginx.conf (adresa a API klíč z .env)
  const env = loadEnv(mode, ".", "");
  const immich = env.IMMICH_URL
    ? {
        "/immich": {
          target: env.IMMICH_URL,
          changeOrigin: true,
          rewrite: (p: string) => p.replace(/^\/immich/, ""),
          headers: { "x-api-key": env.IMMICH_API_KEY ?? "" },
        },
      }
    : undefined;

  return {
    plugins: [react()],
    define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
    server: {
      host: true, // dostupné i z tabletu v LAN při vývoji
      port: 5173,
      proxy: immich,
    },
    test: {
      environment: "jsdom",
      include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    },
  };
});
