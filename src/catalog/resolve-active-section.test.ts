import { expect, test } from "vitest";

import { resolveActiveSection } from "./resolve-active-section";

test.each([
  ["/", null],
  ["/ko/", null],
  ["/en/", null],
  ["/index.html", null],
  ["/en/index.html", null],
  ["/blog", "blog"],
  ["/ko/blog/", "blog"],
  ["/en/blog", "blog"],
  ["/blog/post.html", "blog"],
  ["/ko/blog/index.html", "blog"],
  ["/1", "blog"],
  ["/ko/1/", "blog"],
  ["/en/2", "blog"],
  ["/12.html", "blog"],
  ["/ko/123/index.html", "blog"],
  ["/play", "play"],
  ["/ko/play/", "play"],
  ["/en/play/holdem/", "play"],
  ["/play/holdem/", "play"],
  ["/en/play.html", "play"],
  ["/about", "about"],
  ["/ko/about/", "about"],
  ["/en/about/profile/", "about"],
  ["/404", null],
  ["/404.html", null],
  ["/ko/404/", null],
  ["/unknown", null],
  ["/ko/unknown/", null],
  ["/fr/blog/", null],
  ["/ko/en/play/", null],
  ["/blogger/", null],
  ["/playground/", null],
  ["/about-us/", null],
  ["/1/post/", null],
  ["/ko/2a/", null],
])("should resolve %s to %s", (pathname, expected) => {
  expect(resolveActiveSection(pathname)).toBe(expected);
});
