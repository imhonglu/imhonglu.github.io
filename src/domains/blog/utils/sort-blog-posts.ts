import type { CollectionEntry } from "astro:content";

/** 발행일이 없는 글은 작성일을 기준으로 삼아 최신순으로 정렬한 새 배열을 반환합니다. */
export function sortBlogPosts<T extends Pick<CollectionEntry<"blog">, "data">>(
  posts: readonly T[],
): T[] {
  return posts.toSorted(
    (a, b) =>
      (b.data.publishedAt ?? b.data.createdAt).valueOf() -
      (a.data.publishedAt ?? a.data.createdAt).valueOf(),
  );
}
