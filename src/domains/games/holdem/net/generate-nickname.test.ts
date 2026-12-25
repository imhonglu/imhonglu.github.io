import { describe, expect, it } from "vitest";

import { generateNickname } from "./generate-nickname.ts";
import { sanitizeDisplayName } from "./sanitize-display-name.ts";

describe("generateNickname", () => {
  it.each([-Infinity, -1, 0, Number.NaN])("uses the lower bounds for %s", (value) => {
    expect(generateNickname(() => value)).toEqual({ ko: "훌륭한사자100", en: "GreatLion100" });
  });

  it.each([0.999999, 1, 2, Infinity])("uses the upper bounds for %s", (value) => {
    expect(generateNickname(() => value)).toEqual({ ko: "명랑한치타999", en: "LivelyCheetah999" });
  });

  it.each([
    { values: [0.125, 0.75, 0.425], ko: "용감한돌고래482", en: "BraveDolphin482" },
    { values: [0.8125, 0.6875, 0.5], ko: "화려한까마귀550", en: "DazzlingCrow550" },
  ])("draws the adjective, animal and suffix once each for $ko", ({ values, ko, en }) => {
    let calls = 0;
    const nickname = generateNickname(() => values[calls++] ?? 0);

    expect(calls).toBe(3);
    expect(nickname).toEqual({ ko, en });
  });

  it("keeps all 256 combinations distinct and valid in each language", () => {
    const names = { ko: new Set<string>(), en: new Set<string>() };

    for (let adjective = 0; adjective < 16; adjective++) {
      for (let animal = 0; animal < 16; animal++) {
        const values = [adjective / 16, animal / 16, 0.999999];
        const nickname = generateNickname(() => values.shift() ?? 0);

        for (const locale of ["ko", "en"] as const) {
          const name = nickname[locale];

          expect(name).toMatch(/999$/u);
          expect(name.length).toBeLessThanOrEqual(24);
          expect(sanitizeDisplayName(name, "")).toBe(name);
          names[locale].add(name);
        }
      }
    }

    expect(names.ko.size).toBe(256);
    expect(names.en.size).toBe(256);
  });

  it("shares a three-digit suffix with the default random source", () => {
    const { ko, en } = generateNickname();

    expect(ko).toMatch(/^[가-힣]+[1-9][0-9]{2}$/u);
    expect(en).toMatch(/^[A-Z][a-z]+[A-Z][a-z]+[1-9][0-9]{2}$/u);
    expect(ko.slice(-3)).toBe(en.slice(-3));
  });
});
