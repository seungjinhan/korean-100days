import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // Mirrors astro.config.mjs `base` so import.meta.env.BASE_URL matches the site.
    env: { BASE_URL: "/korean-100days/" },
  },
});
