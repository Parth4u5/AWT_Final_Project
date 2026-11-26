import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      thresholds: { statements: 90, lines: 90 },
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/fixtures/**",
        "src/types.ts",
        "src/types-internal.ts",
        "src/index.ts",
        "src/vitest.config.ts",
      ],
    },
  },
});
