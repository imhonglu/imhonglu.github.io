import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
// @ts-check
import { defineConfig } from "astro/config";

// https://astro.build/config
export default defineConfig({
  site: "https://imhonglu.github.io",
  trailingSlash: "always",

  markdown: { smartypants: false },

  i18n: {
    locales: ["ko", "en"],
    defaultLocale: "en",
    routing: {
      prefixDefaultLocale: true,
      redirectToDefaultLocale: false,
    },
  },

  integrations: [
    mdx(),
    sitemap({
      filter: (page) => page !== "https://imhonglu.github.io/",
      i18n: {
        defaultLocale: "en",
        locales: {
          en: "en",
          ko: "ko",
        },
      },
    }),
  ],
});
