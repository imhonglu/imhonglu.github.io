import { expect, test } from "vitest";

import { sortBlogPosts } from "./sort-blog-posts";

test("sorts a copy newest first by publication date or creation date for drafts", () => {
  const data = { title: "Post", description: "Post" };
  const older = {
    data: { ...data, createdAt: new Date("2024-03-02"), publishedAt: new Date("2024-03-03") },
  };
  const latest = {
    data: { ...data, createdAt: new Date("2024-03-01"), publishedAt: new Date("2024-03-05") },
  };
  const draft = { data: { ...data, createdAt: new Date("2024-03-04") } };
  const posts = [older, latest, draft];

  const sorted = sortBlogPosts(posts);

  expect(sorted).toEqual([latest, draft, older]);
  expect(posts).toEqual([older, latest, draft]);
});
