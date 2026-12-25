// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import { renderInviteQr } from "./render-invite-qr.ts";

const inviteUrl = "https://example.com/ko/holdem/?room=PLAY23";
const label = "방 초대 QR 코드";

function invitePath(url: string) {
  const svg = renderInviteQr({ url, label });
  const path = svg?.querySelector("path")?.getAttribute("d");

  expect(path).toMatch(/\S/u);

  return path;
}

describe("renderInviteQr", () => {
  it("renders a labeled SVG with dark modules and a four-module white margin", () => {
    const svg = renderInviteQr({ url: inviteUrl, label });

    expect(svg).toBeInstanceOf(SVGElement);
    expect(svg?.localName).toBe("svg");
    expect(svg?.getAttribute("role")).toBe("img");
    expect(svg?.getAttribute("aria-label")).toBe(label);
    expect(svg?.getAttribute("data-testid")).toBe("holdem-invite-qr-svg");
    expect(svg?.getAttribute("width")).toBe("152");
    expect(svg?.getAttribute("height")).toBe("152");
    expect(svg?.querySelector('rect[x="-4"][y="-4"][fill="#ffffff"]')).not.toBeNull();
    expect(svg?.querySelector('path[fill="#151923"]')?.getAttribute("d")).toMatch(/\S/u);
  });

  it("distinguishes invite URLs for the same room in different languages", () => {
    const englishUrl = "https://example.com/en/holdem/?room=PLAY23";

    expect(invitePath(inviteUrl)).not.toBe(invitePath(englishUrl));
  });

  it("같은 경로에서 room 쿼리만 바뀌어도 QR 패턴이 달라진다", () => {
    const otherRoom = "https://example.com/ko/holdem/?room=ROOM99";

    expect(invitePath(inviteUrl)).not.toBe(invitePath(otherRoom));
  });

  it.each([150, 225])("추적 쿼리가 %i자여도 버전 12에 들어가면 QR 코드를 만든다", (length) => {
    const url = `${inviteUrl}&utm=${"a".repeat(length)}`;

    expect(renderInviteQr({ url, label })).toBeInstanceOf(SVGElement);
  });

  it.each([255, 1600])("추적 쿼리가 %i자로 버전 12를 초과하면 null을 반환한다", (length) => {
    const url = `${inviteUrl}&utm=${"a".repeat(length)}`;

    expect(renderInviteQr({ url, label })).toBeNull();
  });

  it("trims whitespace around the invite URL", () => {
    expect(invitePath(` \t${inviteUrl}\n `)).toBe(invitePath(inviteUrl));
  });

  it.each(["", " \t\n "])("returns null for a blank URL %j", (url) => {
    expect(renderInviteQr({ url, label })).toBeNull();
  });

  it("returns null when the URL exceeds QR code capacity", () => {
    const url = `https://example.com/${"a".repeat(4000)}`;

    expect(renderInviteQr({ url, label })).toBeNull();
  });

  it("treats HTML metacharacters in the URL and label as data", () => {
    const input = '"><script>alert("x")</script>&';
    const svg = renderInviteQr({ url: `${inviteUrl}&name=${input}`, label: input });

    expect(svg?.getAttribute("aria-label")).toBe(input);
    expect(svg?.querySelector("script")).toBeNull();
  });
});
