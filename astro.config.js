// @ts-check

import { satteri } from "@astrojs/markdown-satteri";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

import { createMarkdownUtilitiesPlugin } from "./src/domains/blog/utils/create-markdown-utilities-plugin.ts";

// https://astro.build/config
export default defineConfig({
  site: "https://imhonglu.github.io",

  // Astro의 기본값 "ignore"는 끝 슬래시를 구분하지 않습니다.
  // GitHub Pages의 정적 디렉터리 경로에 맞춰 표준 URL 끝에 항상 슬래시를 붙입니다.
  // https://docs.astro.build/en/reference/configuration-reference/#trailingslash
  trailingSlash: "always",

  vite: {
    plugins: [tailwindcss()],
  },

  markdown: {
    processor: satteri({
      // 키보드로 입력한 문자를 HTML에서도 그대로 유지하려고 Satteri의 기본 문장 부호 변환을 끕니다.
      // https://docs.astro.build/en/guides/markdown-content/
      features: { smartPunctuation: false },

      // tokens.css에 본문용 CSS를 추가하지 않도록 마크다운이 생성한 HTML에 Tailwind CSS v4 유틸리티 클래스를 붙입니다.
      // https://docs.astro.build/en/guides/markdown-content/
      hastPlugins: [createMarkdownUtilitiesPlugin()],
    }),

    // 기본 github-dark 테마의 코드 주석 대비는 3.05:1로 WCAG AA 기준에 미달합니다.
    // 주석 대비를 6.50:1로 높이기 위해 github-dark-default 테마를 사용합니다.
    // https://docs.astro.build/en/reference/configuration-reference/#markdownshikiconfig
    shikiConfig: { theme: "github-dark-default" },
  },

  i18n: {
    locales: ["ko", "en"],
    defaultLocale: "en",
    routing: {
      // 기본값 false에서는 기본 언어의 접두사가 빠지므로 /en/과 /ko/ 모두에 언어 접두사를 붙입니다.
      // https://docs.astro.build/en/guides/internationalization/#prefixdefaultlocale
      prefixDefaultLocale: true,
    },
  },

  integrations: [
    sitemap({
      // /ko/와 /en/으로 안내하는 리디렉션 페이지까지 색인되지 않도록 사이트맵에서 /를 제외합니다.
      // https://docs.astro.build/en/guides/integrations-guide/sitemap/#filter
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
