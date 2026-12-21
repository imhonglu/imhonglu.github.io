import { type CollectionEntry, getCollection } from "astro:content";

export function isPublishedBlogPost(
  post: Pick<CollectionEntry<"blog">, "data">,
  now: Date = new Date(),
) {
  return Boolean(
    post.data.publishedAt && post.data.publishedAt.valueOf() <= now.valueOf(),
  );
}

export async function getLocalizedBlogPosts(
  locale: string,
  options?: { includeUnpublished?: boolean; now?: Date },
) {
  const { includeUnpublished = false, now = new Date() } = options ?? {};
  const posts = await getCollection(
    "blog",
    (entry) =>
      entry.id.startsWith(`${locale}/`) &&
      (includeUnpublished || isPublishedBlogPost(entry, now)),
  );

  return posts
    .map((post) => ({
      ...post,
      id: post.id.replace(`${locale}/`, ""),
    }))
    .sort(
      (a, b) =>
        (b.data.publishedAt ?? b.data.createdAt).valueOf() -
        (a.data.publishedAt ?? a.data.createdAt).valueOf(),
    );
}
