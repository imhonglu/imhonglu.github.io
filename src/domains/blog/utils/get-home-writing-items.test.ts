import type { CollectionEntry } from "astro:content";
import { expect, test, vi } from "vitest";

import { getHomeWritingItems } from "./get-home-writing-items";
import { getLocalizedBlogPosts } from "./get-localized-blog-posts";

vi.mock("./get-localized-blog-posts", () => ({
  getLocalizedBlogPosts: vi.fn<typeof getLocalizedBlogPosts>(),
}));

const createdAt = new Date("2024-03-01");
const publishedAt = new Date("2024-03-20");

function blogPost(id: string): CollectionEntry<"blog"> {
  return {
    id,
    collection: "blog",
    data: { title: `Post ${id}`, description: id, createdAt, publishedAt },
  };
}

test("shows the first five localized posts by default", async () => {
  vi.mocked(getLocalizedBlogPosts).mockResolvedValueOnce(
    ["a", "b", "c", "d", "e", "f"].map(blogPost),
  );

  const items = await getHomeWritingItems("ko");

  expect(items.map((item) => item.href)).toEqual(["/a/", "/b/", "/c/", "/d/", "/e/"]);
});

test("uses the publication date or falls back to creation within the requested limit", async () => {
  const now = new Date("2024-03-25");
  const fallback = blogPost("b");
  vi.mocked(getLocalizedBlogPosts).mockResolvedValueOnce([
    blogPost("series/a"),
    { ...fallback, data: { ...fallback.data, publishedAt: undefined } },
    blogPost("c"),
  ]);

  const items = await getHomeWritingItems("en", { limit: 2, now });

  expect(getLocalizedBlogPosts).toHaveBeenCalledWith("en", { now });
  expect(items).toEqual([
    { href: "/series/a/", title: "Post series/a", date: publishedAt },
    { href: "/b/", title: "Post b", date: createdAt },
  ]);
});
