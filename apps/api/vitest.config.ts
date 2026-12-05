import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    testTimeout: 60_000,
    // Cold-cache CI runs download the mongod binary inside beforeAll.
    hookTimeout: 180_000,
  },
});
