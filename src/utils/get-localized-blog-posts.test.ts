import { type CollectionEntry, getCollection } from "astro:content";
import { expect, test, vi } from "vitest";
import { getLocalizedBlogPosts } from "./get-localized-blog-posts";

vi.mock("astro:content", () => ({
  getCollection: vi.fn(),
}));

const now = new Date("2024-03-25");

function blogPost(
  id: string,
  createdAt: string,
  publishedAt?: string,
): CollectionEntry<"blog"> {
  return {
    id,
    collection: "blog",
    data: {
      title: id,
      description: id,
      createdAt: new Date(createdAt),
      ...(publishedAt && { publishedAt: new Date(publishedAt) }),
    },
  };
}

const posts = [
  blogPost("ko/post-1", "2024-03-10", "2024-03-15"),
  blogPost("ko/post-2", "2024-03-05", "2024-03-20"),
  blogPost("ko/published-now", "2024-03-21", "2024-03-25"),
  blogPost("ko/draft-1", "2024-03-12"),
  blogPost("ko/draft-2", "2024-03-18"),
  blogPost("ko/scheduled", "2024-03-22", "2024-03-26"),
  blogPost("en/post-3", "2024-03-10", "2024-03-15"),
  blogPost("ko-KR/post-4", "2024-03-10", "2024-03-15"),
];

vi.mocked(getCollection).mockImplementation(async (_collection, filter) =>
  filter ? posts.filter(filter) : posts,
);

test("returns only published posts for the exact locale, newest first", async () => {
  const result = await getLocalizedBlogPosts("ko", { now });

  expect(result.map((post) => post.id)).toEqual([
    "published-now",
    "post-2",
    "post-1",
  ]);
  expect(getCollection).toHaveBeenCalledWith("blog", expect.any(Function));
});

test("sorts drafts by creation date when including unpublished posts", async () => {
  const result = await getLocalizedBlogPosts("ko", {
    includeUnpublished: true,
    now,
  });

  expect(result.map((post) => post.id)).toEqual([
    "scheduled",
    "published-now",
    "post-2",
    "draft-2",
    "post-1",
    "draft-1",
  ]);
});

test("returns an empty array when no posts match the locale", async () => {
  expect(await getLocalizedBlogPosts("fr", { now })).toEqual([]);
});
