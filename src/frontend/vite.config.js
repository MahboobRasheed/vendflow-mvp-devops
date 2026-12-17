import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// In development the browser talks to Vite, which forwards /api to Django (same-origin setup as production,
// where nginx does the forwarding).
export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": { target: process.env.VITE_PROXY_TARGET || "http://127.0.0.1:8000", changeOrigin: true } } },
  test: { environment: "jsdom", setupFiles: ["./src/test/setup.js"] },
});
