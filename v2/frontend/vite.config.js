import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      // 开发时把所有 /v1 和 /clinic 请求代理到后端
      "/v1": { target: "http://localhost:8012", changeOrigin: true },
      "/clinic": { target: "http://localhost:8012", changeOrigin: true },
      "/health": { target: "http://localhost:8012", changeOrigin: true },
      "/federated": { target: "http://localhost:8012", changeOrigin: true },
    },
  },
});
