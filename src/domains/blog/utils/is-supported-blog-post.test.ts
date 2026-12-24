import { expect, test } from "vitest";

import { isSupportedBlogPost } from "./is-supported-blog-post";

test.each([
  ["ko/post", true],
  ["en/post", true],
  ["fr/post", false],
  ["ko-KR/post", false],
  ["constructor/post", false],
])("checks the first path segment of %s", (id, expected) => {
  expect(isSupportedBlogPost({ id })).toBe(expected);
});
