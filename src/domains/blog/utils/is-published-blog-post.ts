import type { CollectionEntry } from "astro:content";

/** 기준 시각까지 글이 발행되었는지 확인합니다. */
export function isPublishedBlogPost(
  post: Pick<CollectionEntry<"blog">, "data">,
  now: Date = new Date(),
) {
  const { publishedAt } = post.data;
  return (
    publishedAt instanceof Date &&
    !Number.isNaN(publishedAt.valueOf()) &&
    publishedAt.valueOf() <= now.valueOf()
  );
}
