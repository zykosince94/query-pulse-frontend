/// <reference types="vitest/config" />
import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The backend serves the API under /api. Proxying it keeps the browser on one origin, so the
// session cookie works without CORS (the same shape Caddy gives us in production). /docs and
// /openapi.json are proxied too: the documentation page links to the API's Swagger UI, and the
// Swagger UI loads its spec from the same origin.
const backend = process.env.QP_BACKEND_URL ?? "http://localhost:8000";
const apiDocsUrl = process.env.QP_API_DOCS_URL ?? "/docs";
const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as {
  version: string;
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __API_DOCS_URL__: JSON.stringify(apiDocsUrl),
  },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  build: {
    rollupOptions: {
      output: {
        // Third-party code changes rarely; keeping it apart from the app's own code means a
        // release re-downloads only the part that changed, and no chunk grows past ~300 kB.
        manualChunks(id: string) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("echarts") || id.includes("zrender")) return undefined; // lazy chunk
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return "react";
          if (id.includes("@tanstack")) return "tanstack";
          return "vendor";
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": { target: backend, changeOrigin: false },
      // /docs and /docs/... exactly: a plain "/docs" prefix could also capture /documentation.
      "^/docs(?:/.*)?$": { target: backend, changeOrigin: false },
      "/openapi.json": { target: backend, changeOrigin: false },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}"],
    css: false,
    restoreMocks: true,
  },
});
