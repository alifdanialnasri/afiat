import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // component tests (tsx) need a DOM; keep the node default for the
    // pure unit tests
    environmentMatchGlobs: [
      ["tests/**/*.test.tsx", "jsdom"],
    ],
  },
});
