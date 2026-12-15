import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  root: "client",
  plugins: [react()],
  build: { outDir: "../dist", emptyOutDir: true },
  // npm run dev: Vite serves the pages, node server.js (port 3000) serves the game
  server: { proxy: { "/api": "http://localhost:3000", "/events": "http://localhost:3000" } },
});
