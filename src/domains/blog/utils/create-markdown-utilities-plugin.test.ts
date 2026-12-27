import { satteri } from "@astrojs/markdown-satteri";
import { Window } from "happy-dom";
import { afterAll, expect, test } from "vitest";

import { createMarkdownUtilitiesPlugin } from "./create-markdown-utilities-plugin";

// 실제 코드 블록에 적용하는 테마로 Shiki 클래스 병합을 검증합니다.
// https://docs.astro.build/en/reference/configuration-reference/#markdownshikiconfig
const shikiConfig = { theme: "github-dark-default" } as const;

const renderer = await satteri({
  // astro.config.js와 마찬가지로 마크다운에 키보드로 입력한 문장 부호를 그대로 유지합니다.
  // https://docs.astro.build/en/guides/markdown-content/
  features: { smartPunctuation: false },
  hastPlugins: [createMarkdownUtilitiesPlugin()],
}).createRenderer({ shikiConfig });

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

test("merges Shiki and block utilities into one class attribute", async () => {
  const { code } = await renderer.render("```js\nconst value = 1;\n```");
  const classes = getPreClasses(code);

  expect(classes).toEqual(
    expect.arrayContaining([
      "astro-code",
      "github-dark-default",
      "overflow-x-auto",
      "rounded-lg",
      "border-line",
      "font-mono",
    ]),
  );
});

test("deduplicates overlapping Shiki, HAST and utility classes", async () => {
  const withClasses = await satteri({
    features: { smartPunctuation: false },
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

test("applies the inline code box only outside pre", async () => {
  const body = await renderBody("```js\nlet value\n```\n\nUse `value`.");
  const block = body.querySelector("pre > code");

  expect(block).not.toBeNull();
  for (const token of ["rounded-sm", "bg-panel", "border-line", "px-1", "py-0.5"]) {
    expect(block?.classList.contains(token)).toBe(false);
    expect(body.querySelector("p > code")?.classList.contains(token)).toBe(true);
  }
});

test("keeps heading spacing and limits the divider to h2", async () => {
  const body = await renderBody("# A\n\n## B\n\n### C\n\n#### D\n\n##### E\n\n###### F");

  expect(body.querySelector("h1.text-h1.font-bold")).not.toBeNull();
  expect(body.querySelector("h2.text-2xl.mb-4.pb-2.border-b.border-line")?.classList).toContain(
    "leading-[1.28]",
  );
  expect(body.querySelector("h3.text-xl.mb-3")?.classList).toContain("leading-[1.32]");
  expect(
    body.querySelector("h4.text-h4.mt-6.mb-2")?.classList.contains("tracking-[-0.015em]"),
  ).toBe(true);
  expect(body.querySelector("h5.text-base.leading-tight")).not.toBeNull();
  expect(body.querySelector("h6.text-sm.leading-tight")).not.toBeNull();
  expect(body.querySelector("h3.border-b, h4.border-b")).toBeNull();
});

test("styles paragraphs, links, images, lists, quotes and horizontal rules", async () => {
  const body = await renderBody(`> [Link](/blog/) ![Image](/image.png)

- [ ] Task

1. Item

---`);

  expect(
    body.querySelector("blockquote.rounded-e-md.bg-panel.border-line-strong > p.text-pretty"),
  ).not.toBeNull();
  expect(
    body
      .querySelector("a.underline.decoration-control.ease-out")
      ?.classList.contains("hover:decoration-current"),
  ).toBe(true);
  expect(body.querySelector("img.rounded-lg")).not.toBeNull();
  expect(body.querySelector("ul.contains-task-list.list-disc.pl-5")).not.toBeNull();
  expect(body.querySelector("ol.list-decimal.pl-5")).not.toBeNull();
  expect(body.querySelector("hr.border-line")).not.toBeNull();
});

test("styles scrollable tables, headers and data cells", async () => {
  const body = await renderBody("| Name |\n| --- |\n| Value |");

  expect(body.querySelector("table.overflow-x-auto.max-w-full.tabular-nums")).not.toBeNull();
  expect(
    body.querySelector("th.border-b.border-line.bg-panel.font-semibold.px-4.py-2"),
  ).not.toBeNull();
  expect(body.querySelector("td.border-b.border-line.px-4.py-2")).not.toBeNull();
});
