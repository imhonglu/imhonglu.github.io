import { type CollectionEntry, getCollection } from "astro:content";

import { isPublishedBlogPost } from "./is-published-blog-post";
import { sortBlogPosts } from "./sort-blog-posts";

/** 지정한 언어의 글을 최신순으로 반환합니다. 기본적으로 발행한 글만 포함합니다. */
export async function getLocalizedBlogPosts(
  locale: string,
  options?: { includeUnpublished?: boolean; now?: Date },
) {
  const { includeUnpublished = false, now = new Date() } = options ?? {};
  const posts: CollectionEntry<"blog">[] = await getCollection(
    "blog",
    (entry: CollectionEntry<"blog">) =>
      entry.id.startsWith(`${locale}/`) && (includeUnpublished || isPublishedBlogPost(entry, now)),
  );

  return sortBlogPosts(posts).map((post) => ({
    ...post,
    id: post.id.slice(locale.length + 1),
  }));
}
