/// <reference types="astro/client" />

import { runInNewContext } from "node:vm";

import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import { afterAll, expect, test, vi } from "vitest";

/** 타입 검사에서 .astro 모듈을 직접 해석할 수 없어 컨테이너의 입력 타입을 사용합니다. */
type AstroComponent = Parameters<AstroContainer["renderToString"]>[0];
const { "./holdem-legacy-redirect.astro": HoldemLegacyRedirect } = import.meta.glob<AstroComponent>(
  "./holdem-legacy-redirect.astro",
  {
    eager: true,
    import: "default",
  },
);

const site = "https://imhonglu.github.io";
const container = await AstroContainer.create({ astroConfig: { site } });
const window = new Window();
afterAll(() => window.happyDOM.close());

test.each([
  ["ko", "/ko/holdem/"],
  ["en", "/en/holdem/"],
])("기존 %s 홀덤 주소는 색인을 차단하고 쿼리와 해시를 보존해 이동한다", async (locale, path) => {
  const html = await container.renderToString(HoldemLegacyRedirect, { props: { locale } });
  const document = new window.DOMParser().parseFromString(html, "text/html");

  expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(site + path);
  expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex");

  const script = document.querySelector("script");
  expect.assert(script);
  const replace = vi.fn<(url: string) => void>();
  const location = { search: "?ref=home", hash: "#demo", replace };
  runInNewContext(script.textContent, { window: { location } });

  expect(replace).toHaveBeenCalledExactlyOnceWith(path + "?ref=home#demo");
});
