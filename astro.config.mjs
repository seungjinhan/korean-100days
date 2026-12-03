// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import { BASE } from "./scripts/base.mjs";
import pwa from "./scripts/pwa-integration.mjs";

export default defineConfig({
  site: "https://seungjinhan.github.io",
  base: BASE,
  trailingSlash: "always",
  output: "static",
  integrations: [
    // Not for search: the admin page, the offline fallback and the post-detail shell (its content is in ?id=).
    sitemap({ filter: (page) => !/\/(admin|offline|info\/post)\//.test(page) }),
    pwa(),
  ],
});
