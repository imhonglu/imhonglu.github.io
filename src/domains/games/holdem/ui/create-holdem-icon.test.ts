// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import { APP_ICON_PATHS, type AppIconName } from "../../../../catalog/app-icon-paths.ts";
import { createHoldemIcon } from "./create-holdem-icon.ts";

const names = [
  "setting",
  "close",
  "volume",
  "volume-mute",
  "question-circle",
] satisfies AppIconName[];

describe.each(names)("createHoldemIcon(%s)", (name) => {
  it.each([
    { size: undefined, expected: "16" },
    { size: 20, expected: "20" },
  ] as const)("$expected px 크기의 장식용 SVG에 공용 경로 하나를 담는다", ({ size, expected }) => {
    const icon = createHoldemIcon(name, size);

    expect(icon.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(icon.localName).toBe("svg");
    expect(icon.getAttribute("width")).toBe(expected);
    expect(icon.getAttribute("height")).toBe(expected);
    expect(icon.getAttribute("viewBox")).toBe("0 0 24 24");
    expect(icon.getAttribute("fill")).toBe("currentColor");
    expect(icon.getAttribute("aria-hidden")).toBe("true");
    expect(icon.getAttribute("focusable")).toBe("false");
    expect(icon.children).toHaveLength(1);
    expect(icon.firstElementChild?.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(icon.firstElementChild?.localName).toBe("path");
    expect(icon.firstElementChild?.getAttribute("d")).toBe(APP_ICON_PATHS[name]);
  });
});
