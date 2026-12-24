import { expect, test } from "vitest";

import { isPublishedBlogPost } from "./is-published-blog-post";

const now = new Date("2024-03-25");
const data = { title: "Post", description: "Post", createdAt: new Date("2024-03-01") };

test.each([
  [new Date(now.valueOf() - 1), true],
  [new Date(now.valueOf()), true],
  [new Date(now.valueOf() + 1), false],
  [new Date(Number.NaN), false],
])("checks publication at %s against the cutoff", (publishedAt, expected) => {
  expect(isPublishedBlogPost({ data: { ...data, publishedAt } }, now)).toBe(expected);
});

test("rejects a post without a publication date", () => {
  expect(isPublishedBlogPost({ data }, now)).toBe(false);
});
