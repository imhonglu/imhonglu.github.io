import type { SatteriResolvedOptions } from "@astrojs/markdown-satteri";

const utilities: Record<string, string> = {
  img: "rounded-md",
  p: "text-pretty",
  hr: "border-line",
  h1: "mt-6 text-h1 leading-[1.22] font-bold tracking-[-0.03em] text-balance break-keep",
  h2: "mt-10 mb-4 border-b border-line pb-[0.4rem] text-h2 leading-[1.28] font-semibold tracking-[-0.025em] text-balance break-keep",
  h3: "mt-7 mb-3 text-h3 leading-[1.32] font-semibold tracking-[-0.02em] text-balance break-keep",
  h4: "mt-[1.35rem] mb-2 text-h4 leading-[1.35] font-semibold tracking-[-0.015em] text-balance break-keep",
  h5: "mt-6 text-h5 leading-[var(--leading-tight)] font-semibold tracking-[-0.02em] text-balance break-keep",
  h6: "mt-6 text-h6 leading-[var(--leading-tight)] font-semibold tracking-[-0.02em] text-balance break-keep",
  a: "underline decoration-line-strong decoration-1 underline-offset-[0.22em] transition-[text-decoration-color] duration-(--duration-normal) ease-[ease] hover:decoration-current motion-reduce:transition-none",
  ul: "list-disc pl-5",
  ol: "list-decimal pl-5",
  code: "rounded-xs border border-line bg-panel px-1.5 py-0.5 font-mono text-[0.875em] tracking-normal",
  pre: "overflow-x-auto rounded-md border border-line px-6 py-5 font-mono text-sm/[var(--leading-code)] tracking-normal",
  blockquote: "rounded-e-sm border-s-[3px] border-line-strong bg-panel px-4 py-3 text-ink-muted",
  table: "block w-max max-w-full overflow-x-auto text-sm/[inherit] tabular-nums",
  th: "border-b border-line bg-panel px-3.5 py-2.5 text-left font-semibold",
  td: "border-b border-line px-3.5 py-2.5",
};

/** 마크다운에서 생성한 요소의 기존 클래스에 블로그 본문용 Tailwind 유틸리티를 추가합니다. */
export function createMarkdownUtilitiesPlugin() {
  return {
    name: "markdown-utilities",
    element: {
      filter: Object.keys(utilities),
      visit(node, ctx) {
        if (node.tagName === "code") {
          let parent = ctx.parent(node);
          while (parent.type === "element") {
            if (parent.tagName === "pre") {
              return;
            }
            parent = ctx.parent(parent);
          }
        }

        const { class: classAttribute, className } = node.properties;
        const tokens = [classAttribute, className, utilities[node.tagName]]
          .flat()
          .join(" ")
          .trim()
          .split(/\s+/);
        const classes = [...new Set(tokens)];

        // Shiki의 class와 HAST의 className은 모두 HTML의 class 속성으로 출력됩니다.
        if (typeof classAttribute === "string") {
          if ("className" in node.properties) {
            ctx.setProperty(node, "className", null);
          }
          ctx.setProperty(node, "class", classes.join(" "));
          return;
        }

        ctx.setProperty(node, "className", classes);
      },
    },
  } satisfies SatteriResolvedOptions["hastPlugins"][number];
}
