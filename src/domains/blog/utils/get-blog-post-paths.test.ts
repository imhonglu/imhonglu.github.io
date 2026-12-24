import { type CollectionEntry, getCollection } from "astro:content";
import { expect, test, vi } from "vitest";

import { getBlogPostPaths } from "./get-blog-post-paths";

vi.mock("astro:content", () => ({
  getCollection: vi.fn<typeof getCollection>(),
}));

const now = new Date("2024-03-25");

function blogPost(id: string, publishedAt?: string): CollectionEntry<"blog"> {
  return {
    id,
    collection: "blog",
    data: {
      title: id,
      description: id,
      createdAt: new Date("2024-03-01"),
      ...(publishedAt && { publishedAt: new Date(publishedAt) }),
    },
  };
}

test("loads the collection once and returns newest paths with locales in language order", async () => {
  const older = blogPost("ko/older", "2024-03-20");
  const newer = blogPost("ko/series/newer", "2024-03-25");
  vi.mocked(getCollection).mockResolvedValueOnce([
    older,
    blogPost("en/series/newer", "2024-03-21"),
    newer,
    blogPost("en/other", "2024-03-22"),
    blogPost("ko-KR/older", "2024-03-22"),
    blogPost("ko/draft"),
  ]);

  const paths = await getBlogPostPaths("ko", { now });

  expect(getCollection).toHaveBeenCalledExactlyOnceWith("blog");
  expect(paths).toEqual([
    {
      params: { slug: "series/newer" },
      props: { post: { ...newer, id: "series/newer" }, alternateLocales: ["ko", "en"] },
    },
    {
      params: { slug: "older" },
      props: { post: { ...older, id: "older" }, alternateLocales: ["ko"] },
    },
  ]);
});

test.each([undefined, "2024-03-26"])(
  "excludes translations with publication date %s",
  async (date) => {
    vi.mocked(getCollection).mockResolvedValueOnce([
      blogPost("en/post", "2024-03-20"),
      blogPost("ko/post", date),
      blogPost("ko/post-2", "2024-03-20"),
    ]);

    const paths = await getBlogPostPaths("en", { now });

    expect(paths.map(({ props }) => props.alternateLocales)).toEqual([["en"]]);
  },
);
