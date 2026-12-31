// @vitest-environment happy-dom
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { HoldemSegmentGroup } from "./holdem-segment-group.ts";

const options = [
  { value: 2, label: "Two", testId: "two" },
  { value: 4, label: "Four", testId: "four", className: "four-players" },
];

describe("HoldemSegmentGroup", () => {
  it("rejects duplicate option values", () => {
    const controller = new AbortController();
    onTestFinished(() => controller.abort());

    expect(
      () =>
        new HoldemSegmentGroup({
          label: "Players",
          options: [...options, { value: 2, label: "Pair", testId: "pair" }],
          signal: controller.signal,
          onSelect: vi.fn<(value: number) => void>(),
        }),
    ).toThrow(new RangeError("Duplicate segment option value: 2"));
  });

  it("requests the original value after the source option changes", () => {
    const controller = new AbortController();
    onTestFinished(() => controller.abort());
    const option = { value: 2, label: "Two", testId: "two" };
    const onSelect = vi.fn<(value: number) => void>();
    const group = new HoldemSegmentGroup({
      label: "Players",
      options: [option],
      signal: controller.signal,
      onSelect,
    });

    option.value = 4;
    group.getButton(2)?.click();
    expect(onSelect).toHaveBeenCalledWith(2);
  });

  it("requests selection without changing the confirmed value and stops after abort", () => {
    const controller = new AbortController();
    onTestFinished(() => controller.abort());
    const onSelect = vi.fn<(value: number) => void>();
    const group = new HoldemSegmentGroup({
      className: "players",
      testId: "players",
      label: "Players",
      options,
      signal: controller.signal,
      onSelect,
    });
    const { element } = group;
    const [two, four] = element.querySelectorAll("button");
    expect(element.getAttribute("role")).toBe("group");
    expect(element.getAttribute("aria-label")).toBe("Players");
    expect(element.getAttribute("data-testid")).toBe("holdem-players");
    expect(element.classList.contains("players")).toBe(true);
    expect(element.childElementCount).toBe(2);
    expect(group.getButton(2)).toBe(two);
    expect(group.getButton(4)).toBe(four);
    expect(group.getButton(3)).toBeUndefined();
    expect("buttons" in group).toBe(false);
    expect(two.textContent).toBe("Two");
    expect(four.textContent).toBe("Four");
    expect(two.classList.contains("holdem-two")).toBe(true);
    expect(four.classList.contains("four-players")).toBe(true);
    expect(four.getAttribute("data-testid")).toBe("holdem-four");
    expect(two.getAttribute("aria-pressed")).toBe("false");
    expect(four.getAttribute("aria-pressed")).toBe("false");

    group.setSelected(2);
    four.click();
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenLastCalledWith(4);
    expect(two.getAttribute("aria-pressed")).toBe("true");
    expect(four.getAttribute("aria-pressed")).toBe("false");

    group.setSelected(4);
    expect(two.getAttribute("aria-pressed")).toBe("false");
    expect(four.getAttribute("aria-pressed")).toBe("true");

    controller.abort();
    two.click();
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("clears all pressed states when the selection is null", () => {
    const controller = new AbortController();
    onTestFinished(() => controller.abort());
    const group = new HoldemSegmentGroup({
      label: "Players",
      options: [...options, { value: NaN, label: "Auto", testId: "auto" }],
      signal: controller.signal,
      onSelect: vi.fn<(value: number) => void>(),
    });

    group.setSelected(NaN);
    expect(group.getButton(NaN)?.getAttribute("aria-pressed")).toBe("true");

    group.setSelected(null);
    for (const button of group.element.querySelectorAll("button")) {
      expect(button.getAttribute("aria-pressed")).toBe("false");
    }
  });

  it("ignores clicks while all buttons are disabled and accepts them again when enabled", () => {
    const controller = new AbortController();
    onTestFinished(() => controller.abort());
    const onSelect = vi.fn<(value: number) => void>();
    const group = new HoldemSegmentGroup({
      label: "Players",
      options,
      signal: controller.signal,
      onSelect,
    });
    const buttons = group.element.querySelectorAll("button");

    group.setDisabled(true);
    for (const button of buttons) {
      expect(button.disabled).toBe(true);
      button.click();
    }
    expect(onSelect).not.toHaveBeenCalled();

    group.setDisabled(false);
    for (const button of buttons) {
      expect(button.disabled).toBe(false);
      button.click();
    }
    expect(onSelect.mock.calls).toEqual([[2], [4]]);
  });

  it("updates group and button labels in place", () => {
    const controller = new AbortController();
    onTestFinished(() => controller.abort());
    const group = new HoldemSegmentGroup({
      label: "Players",
      options,
      signal: controller.signal,
      onSelect: vi.fn<(value: number) => void>(),
    });
    const { element } = group;
    const [two, four] = element.querySelectorAll("button");

    group.setLabels((value) => `${value}명`);
    group.setGroupLabel("인원");

    expect(group.element).toBe(element);
    expect(element.getAttribute("aria-label")).toBe("인원");
    expect(element.firstElementChild).toBe(two);
    expect(element.lastElementChild).toBe(four);
    expect(two.textContent).toBe("2명");
    expect(four.textContent).toBe("4명");
  });
});
