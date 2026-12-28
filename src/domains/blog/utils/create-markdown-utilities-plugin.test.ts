import { satteri } from "@astrojs/markdown-satteri";
import { Window } from "happy-dom";
import { afterAll, expect, test } from "vitest";

import astroConfig from "../../../../astro.config.js";
import { createMarkdownUtilitiesPlugin } from "./create-markdown-utilities-plugin";

const { markdown } = astroConfig;
expect.assert(markdown?.processor && markdown.shikiConfig);
const { shikiConfig } = markdown;
const renderer = await markdown.processor.createRenderer({ shikiConfig });

const window = new Window();
afterAll(() => window.happyDOM.close());

async function renderBody(markdown: string) {
  const { code } = await renderer.render(markdown);
  return new window.DOMParser().parseFromString(code, "text/html").body;
}

/** DOM 파서가 중복 속성을 버리기 전에 원본 HTML에서 pre의 단일 class 속성을 검사합니다. */
function getPreClasses(html: string) {
  const pre = html.match(/<pre\b[^>]*>/)?.[0];
  expect(pre?.match(/\sclass=/g)).toHaveLength(1);
  return pre?.match(/\sclass="([^"]*)"/)?.[1].split(/\s+/) ?? [];
}

/**
 * Shiki가 출력한 sRGB 색상을 WCAG 상대 휘도로 변환합니다.
 * https://www.w3.org/WAI/WCAG22/Understanding/relative-luminance.html
 */
function relativeLuminance(color: string) {
  expect(color).toMatch(/^#[\da-f]{6}$/i);
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(color.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

test("TypeScript 주석과 코드 블록 배경의 명도 대비가 WCAG AA 기준인 4.5:1 이상이다", async () => {
  const body = await renderBody("```ts\n// 주석\nconst value = 1;\n```");
  const block = body.querySelector("pre");
  const comment = body.querySelector("pre > code > .line > span");
  expect.assert(block && comment instanceof window.HTMLElement);
  expect(comment.textContent).toBe("// 주석");

  const foreground = relativeLuminance(comment.style.color);
  const background = relativeLuminance(block.style.backgroundColor);
  const contrast =
    (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
  expect(contrast).toBeGreaterThanOrEqual(4.5);
});

test("코드 블록의 class 속성 하나에 Shiki 테마와 본문 스타일을 함께 유지한다", async () => {
  const { code } = await renderer.render("```js\nconst value = 1;\n```");
  const classes = getPreClasses(code);

  expect(classes).toEqual(
    expect.arrayContaining([
      "astro-code",
      shikiConfig.theme,
      "overflow-x-auto",
      "rounded-lg",
      "border-line",
      "font-mono",
    ]),
  );
});

test("Shiki와 HAST 플러그인이 추가한 클래스가 겹치면 하나만 남긴다", async () => {
  const withClasses = await satteri({
    hastPlugins: [
      {
        name: "existing-classes",
        element: {
          filter: ["pre"],
          visit(node, ctx) {
            ctx.setProperty(node, "className", ["example", "astro-code", "border-line"]);
          },
        },
      },
      createMarkdownUtilitiesPlugin(),
    ],
  }).createRenderer({ shikiConfig });
  const { code } = await withClasses.render("```js\nlet value\n```");
  const classes = getPreClasses(code);

  expect(classes).toEqual(
    expect.arrayContaining(["example", "astro-code", "border-line", "font-mono"]),
  );
  expect(new Set(classes).size).toBe(classes.length);
});

test("본문의 인라인 코드에만 테두리와 배경을 적용한다", async () => {
  const body = await renderBody("```js\nlet value\n```\n\nUse `value`.");
  const block = body.querySelector("pre > code");
  const inline = body.querySelector("p > code");

  expect.assert(block && inline);
  for (const token of ["rounded-sm", "bg-panel", "border-line", "px-1", "py-0.5"]) {
    expect(block.classList).not.toContain(token);
    expect(inline.classList).toContain(token);
  }
});

test("제목 단계별 글자 크기와 간격을 유지하고 h2에만 구분선을 표시한다", async () => {
  const body = await renderBody("# A\n\n## B\n\n### C\n\n#### D\n\n##### E\n\n###### F");

  expect(body.querySelector("h1.text-h1.font-bold")).not.toBeNull();
  expect(body.querySelector("h2.text-2xl.mb-4.pb-2.border-b.border-line")?.classList).toContain(
    "leading-[1.28]",
  );
  expect(body.querySelector("h3.text-xl.mb-3")?.classList).toContain("leading-[1.32]");
  expect(body.querySelector("h4.text-h4.mt-6.mb-2")?.classList).toContain("tracking-[-0.015em]");
  expect(body.querySelector("h5.text-base.leading-tight")).not.toBeNull();
  expect(body.querySelector("h6.text-sm.leading-tight")).not.toBeNull();
  expect(body.querySelector(":is(h1,h3,h4,h5,h6).border-b")).toBeNull();
});

test("인용문 안의 문단과 링크, 이미지, 목록과 구분선에 본문 스타일을 적용한다", async () => {
  const body = await renderBody(`> [Link](/blog/) ![Image](/image.png)

- [ ] Task

1. Item

---`);

  expect(
    body.querySelector("blockquote.rounded-e-md.bg-panel.border-line-strong > p.text-pretty"),
  ).not.toBeNull();
  expect(body.querySelector("a.underline.decoration-control.ease-out")?.classList).toContain(
    "hover:decoration-current",
  );
  expect(body.querySelector("img.rounded-lg")).not.toBeNull();
  expect(body.querySelector("ul.contains-task-list.list-disc.pl-5")).not.toBeNull();
  expect(body.querySelector("ol.list-decimal.pl-5")).not.toBeNull();
  expect(body.querySelector("hr.border-line")).not.toBeNull();
});

test("표에 가로 스크롤을 허용하고 머리글과 데이터 셀을 구분한다", async () => {
  const body = await renderBody("| Name |\n| --- |\n| Value |");

  expect(body.querySelector("table.overflow-x-auto.max-w-full.tabular-nums")).not.toBeNull();
  expect(
    body.querySelector("th.border-b.border-line.bg-panel.font-semibold.px-4.py-2"),
  ).not.toBeNull();
  expect(body.querySelector("td.border-b.border-line.px-4.py-2")).not.toBeNull();
});
