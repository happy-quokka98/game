import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

// npm run dev also starts the game server on its own port, so it never clashes with a running `npm start` (3000)
const API = 3100;
let srv; // one server even when Vite restarts itself and calls configureServer again
const gameServer = () => ({
  name: "kvali-game-server",
  apply: "serve",
  configureServer() {
    if (srv) return;
    srv = spawn(process.execPath, ["--watch", fileURLToPath(new URL("server.js", import.meta.url))], { stdio: "inherit", env: { ...process.env, PORT: String(API), NO_OPEN: "1" } });
    process.on("exit", () => srv.kill());
  },
});

const target = "http://localhost:" + API;
export default defineConfig({
  root: "client",
  plugins: [react(), gameServer()],
  build: { outDir: "../dist", emptyOutDir: true },
  server: { open: "/host", proxy: { "/api": target, "/events": target } },
});
