import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      // La API compara el origen con `Host`: el proxy tiene que conservarlo.
      "/api": { target: process.env.API_URL ?? "http://localhost:3000", changeOrigin: false },
    },
  },
});
