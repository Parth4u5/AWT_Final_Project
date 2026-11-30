import { fileURLToPath } from "node:url";

import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

const shared = fileURLToPath(
  new URL("../../packages/shared/src/index.ts", import.meta.url),
);
const engine = fileURLToPath(
  new URL("../../packages/engine/src/index.ts", import.meta.url),
);

export default defineConfig({
  plugins: [...reactRouter(), tailwindcss()],
  resolve: {
    alias: {
      "@jsflow/shared": shared,
      "@jsflow/engine": engine,
    },
  },
  server: {
    proxy: {
      "/api": { target: "http://localhost:5000", changeOrigin: true },
    },
  },
});
