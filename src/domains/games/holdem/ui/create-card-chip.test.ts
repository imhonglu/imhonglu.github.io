// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import { createCardChip } from "./create-card-chip.ts";

describe("createCardChip", () => {
  it("combines red suit styling with the supplied surface and spacing", () => {
    const chip = createCardChip({ text: "A♥", isRed: true, className: "bg-panel px-2" });

    expect(chip.localName).toBe("span");
    expect(chip.lang).toBe("en");
    expect(chip.textContent).toBe("A♥");
    expect([...chip.classList]).toEqual(
      expect.arrayContaining([
        "rounded-sm",
        "border",
        "font-mono",
        "text-xs",
        "leading-none",
        "font-semibold",
        "bg-panel",
        "px-2",
        "text-danger",
      ]),
    );
    expect(chip.classList.contains("text-ink")).toBe(false);
  });

  it("uses the default ink color for black suits without extra classes", () => {
    const chip = createCardChip({ text: "10♠", isRed: false });

    expect(chip.classList.contains("text-ink")).toBe(true);
    expect(chip.classList.contains("text-danger")).toBe(false);
  });
});
