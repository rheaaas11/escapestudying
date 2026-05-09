import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const apiProxyTarget = `http://127.0.0.1:${process.env.ELEVENLABS_PROXY_PORT ?? "8787"}`;

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api/elevenlabs": {
        target: apiProxyTarget,
        changeOrigin: true,
      },
      "/api/answer-check": {
        target: apiProxyTarget,
        changeOrigin: true,
      },
      "/api/realtime-transcription-session": {
        target: apiProxyTarget,
        changeOrigin: true,
      },
      "/api/generate-rooms": {
        target: apiProxyTarget,
        changeOrigin: true,
      },
    },
  },
});
