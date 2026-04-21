import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3001,
    proxy: {
      "/health": { target: "http://localhost:8012", changeOrigin: true },
      "/clinic": { target: "http://localhost:8012", changeOrigin: true },
      "/patient": { target: "http://localhost:8012", changeOrigin: true },
      "/records": { target: "http://localhost:8012", changeOrigin: true },
      "/upload": { target: "http://localhost:8012", changeOrigin: true },
      "/federated": { target: "http://localhost:8012", changeOrigin: true },
    },
  },
});
