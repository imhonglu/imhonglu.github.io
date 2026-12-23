// @ts-check

import { satteri } from "@astrojs/markdown-satteri";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

import { createMarkdownUtilitiesPlugin } from "./src/domains/blog/utils/markdown-utilities.ts";

// https://astro.build/config
export default defineConfig({
  site: "https://imhonglu.github.io",
  trailingSlash: "always",

  vite: {
    plugins: [tailwindcss()],
  },

  markdown: {
    processor: satteri({
      features: { smartPunctuation: false },
      hastPlugins: [createMarkdownUtilitiesPlugin()],
    }),
  },

  i18n: {
    locales: ["ko", "en"],
    defaultLocale: "en",
    routing: {
      prefixDefaultLocale: true,
      redirectToDefaultLocale: false,
    },
  },

  integrations: [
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
