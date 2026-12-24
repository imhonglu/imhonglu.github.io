import { type CollectionEntry, getCollection } from "astro:content";

import { isPublishedBlogPost } from "./is-published-blog-post";
import { sortBlogPosts } from "./sort-blog-posts";

/** 지정한 언어의 글을 최신순으로 반환합니다. */
export async function getLocalizedBlogPosts(
  locale: string,
  options?: {
    /** 미발행 글을 포함할지 지정합니다. 생략하면 발행한 글만 반환합니다. */
    canIncludeUnpublished?: boolean;
    now?: Date;
  },
) {
  const { canIncludeUnpublished = false, now = new Date() } = options ?? {};
  const posts: CollectionEntry<"blog">[] = await getCollection(
    "blog",
    (entry: CollectionEntry<"blog">) =>
      entry.id.startsWith(`${locale}/`) &&
      (canIncludeUnpublished || isPublishedBlogPost(entry, now)),
  );

  return sortBlogPosts(posts).map((post) => ({
    ...post,
    id: post.id.slice(locale.length + 1),
  }));
}
