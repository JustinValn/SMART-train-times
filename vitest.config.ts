import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      { test: { name: "pacific", include: ["test/**/*.test.ts"], env: { TZ: "America/Los_Angeles" } } },
      { test: { name: "new-york", include: ["test/**/*.test.ts"], env: { TZ: "America/New_York" } } },
    ],
  },
});
