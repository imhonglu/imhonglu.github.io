import { type CollectionEntry, getCollection } from "astro:content";
import { expect, test, vi } from "vitest";
import { blogSchema } from "../content.config";
import {
  getLocalizedBlogPosts,
  getPublishedBlogPostLocales,
  isPublishedBlogPost,
  isSupportedBlogPost,
} from "./get-localized-blog-posts";

vi.mock("astro:content", async () => ({
  defineCollection: vi.fn(),
  getCollection: vi.fn(),
  z: (await import("astro/zod")).z,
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

test("matches only supported locale segments", () => {
  expect(isSupportedBlogPost({ id: "ko/1" })).toBe(true);
  expect(isSupportedBlogPost({ id: "en/2" })).toBe(true);
  expect(isSupportedBlogPost({ id: "fr/3" })).toBe(false);
  expect(isSupportedBlogPost({ id: "ko-KR/4" })).toBe(false);
});

test("returns published locales in language order for the exact slug", async () => {
  vi.mocked(getCollection).mockResolvedValueOnce([
    blogPost("en/post-1", "2024-03-10", "2024-03-25"),
    ...posts,
  ]);
  expect(await getPublishedBlogPostLocales("post-1", { now })).toEqual([
    "ko",
    "en",
  ]);
  expect(await getPublishedBlogPostLocales("post-3", { now })).toEqual(["en"]);
  expect(await getPublishedBlogPostLocales("post-4", { now })).toEqual([]);
});

test.each(["scheduled", "draft-1"])(
  "excludes an unpublished translation of %s",
  async (slug) => {
    vi.mocked(getCollection).mockResolvedValueOnce([
      ...posts,
      blogPost(`en/${slug}`, "2024-03-10", "2024-03-15"),
    ]);
    expect(await getPublishedBlogPostLocales(slug, { now })).toEqual(["en"]);
  },
);

test("rejects invalid and missing publication dates", () => {
  const invalid = blogPost("ko/invalid", "2024-03-10", "invalid");
  const draft = blogPost("ko/draft", "2024-03-10");
  expect(isPublishedBlogPost(invalid, now)).toBe(false);
  expect(isPublishedBlogPost(draft, now)).toBe(false);
});

test.each([null, ""])("treats empty dates (%j) as missing", (empty) => {
  const { data } = blogPost("ko/draft", "2024-03-10");
  const draft = blogSchema.parse({
    ...data,
    updatedAt: empty,
    publishedAt: empty,
  });
  expect(draft.updatedAt).toBeUndefined();
  expect(draft.publishedAt).toBeUndefined();
  expect(isPublishedBlogPost({ data: draft }, now)).toBe(false);
  expect(blogSchema.safeParse({ ...data, createdAt: empty }).success).toBe(
    false,
  );
});
