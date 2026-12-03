// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

export default defineConfig({
  site: "https://seungjinhan.github.io",
  base: "/korean-100days",
  trailingSlash: "always",
  output: "static",
  integrations: [sitemap()],
});
