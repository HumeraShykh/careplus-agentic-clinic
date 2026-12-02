import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const API = `http://127.0.0.1:${process.env.API_PORT ?? 47323}`;

// Dev: Vite (47322) serves the React app and proxies /api + /mcp to the Express API (47323).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 47322,
    strictPort: true,
    proxy: { "/api": { target: API, changeOrigin: true }, "/mcp": { target: API, changeOrigin: true } },
  },
  preview: { port: 47322 },
  build: { chunkSizeWarningLimit: 900 },
});
