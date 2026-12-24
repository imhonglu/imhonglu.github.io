import { expect, test } from "vitest";

import { type CatalogApp, getCatalogApps } from "./get-catalog-apps";

test("앱 목록의 ID는 고유하며 각 앱에는 유효한 링크와 한국어 및 영어 소개가 있다", () => {
  const apps = getCatalogApps();

  const holdem = apps.find((app) => app.id === "holdem");
  expect(holdem).toMatchObject({ kind: "game", href: "/play/holdem/" });
  expect(holdem?.locales?.toSorted()).toEqual(["en", "ko"]);
  expect(new Set(apps.map((app) => app.id)).size).toBe(apps.length);

  for (const app of apps) {
    expect(app.id).toMatch(/\S/);
    const externalHref = expect.stringMatching(/^https:\/\/\S+$/);
    const expectedHref = app.external ? externalHref : `/play/${app.id}/`;
    expect(app.href).toEqual(expectedHref);

    expect(app.title.ko).toMatch(/\S/);
    expect(app.title.en).toMatch(/\S/);
    expect(app.summary.ko).toMatch(/\S/);
    expect(app.summary.en).toMatch(/\S/);
  }
});

test("유형을 생략하면 전체 앱을, 지정하면 해당 유형의 앱만 등록 순서대로 반환한다", () => {
  const catalog = [
    {
      id: "maze",
      kind: "game",
      href: "/games/maze/",
      title: { ko: "미로", en: "Maze" },
      summary: { ko: "출구 찾기", en: "Find the exit" },
      tags: [],
    },
    {
      id: "timer",
      kind: "tool",
      href: "/tools/timer/",
      title: { ko: "타이머", en: "Timer" },
      summary: { ko: "시간 재기", en: "Measure time" },
      tags: [],
    },
    {
      id: "cards",
      kind: "game",
      href: "/games/cards/",
      title: { ko: "카드", en: "Cards" },
      summary: { ko: "짝 맞추기", en: "Match pairs" },
      tags: [],
    },
  ] satisfies readonly CatalogApp[];

  expect(getCatalogApps(undefined, catalog).map((app) => app.id)).toEqual([
    "maze",
    "timer",
    "cards",
  ]);
  expect(getCatalogApps("game", catalog).map((app) => app.id)).toEqual(["maze", "cards"]);
  expect(getCatalogApps("tool", catalog).map((app) => app.id)).toEqual(["timer"]);
});
