import { expect, test } from "vitest";

import { getCatalogApps } from "./apps";

test("앱 목록의 ID는 고유하며 각 앱에는 유효한 링크와 한국어 및 영어 소개가 있다", () => {
  const apps = getCatalogApps();

  expect(Array.isArray(apps)).toBe(true);
  expect(new Set(apps.map((app) => app.id)).size).toBe(apps.length);

  for (const app of apps) {
    expect(app.id).toMatch(/\S/);
    expect(app.href).toMatch(/^(?:\/|https:\/\/)/);

    for (const locale of ["ko", "en"] as const) {
      expect(app.title[locale]).toMatch(/\S/);
      expect(app.summary[locale]).toMatch(/\S/);
    }
  }
});

test("게임과 도구 목록은 각 유형의 앱만 포함하고 전체 앱을 중복 없이 구성한다", () => {
  const apps = getCatalogApps();
  const games = getCatalogApps("game");
  const tools = getCatalogApps("tool");

  expect(games.every((app) => app.kind === "game")).toBe(true);
  expect(tools.every((app) => app.kind === "tool")).toBe(true);

  const combined = [...games, ...tools];
  expect(combined).toHaveLength(apps.length);
  expect(combined).toEqual(expect.arrayContaining([...apps]));
});
