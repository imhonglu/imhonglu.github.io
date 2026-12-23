import { type CollectionEntry, getCollection } from "astro:content";

import { LANGUAGES, type Locale } from "../../../i18n/consts";
import { isValidLocale } from "../../../i18n/utils/is-valid-locale";

/** 글 ID의 첫 경로가 지원 언어 코드인지 확인합니다. */
export function isSupportedBlogPost(entry: Pick<CollectionEntry<"blog">, "id">) {
  return Object.hasOwn(LANGUAGES, entry.id.split("/")[0]);
}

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

/** 지정한 슬러그의 글이 발행된 언어 목록을 반환합니다. */
export async function getPublishedBlogPostLocales(
  slug: string,
  options?: { now?: Date },
): Promise<Locale[]> {
  const { now = new Date() } = options ?? {};
  const posts = await getCollection("blog");

  return Object.keys(LANGUAGES)
    .filter(isValidLocale)
    .filter((locale) =>
      posts.some((entry) => entry.id === `${locale}/${slug}` && isPublishedBlogPost(entry, now)),
    );
}

/** 지정한 언어의 글을 최신순으로 반환합니다. 기본적으로 발행한 글만 포함합니다. */
export async function getLocalizedBlogPosts(
  locale: string,
  options?: { includeUnpublished?: boolean; now?: Date },
) {
  const { includeUnpublished = false, now = new Date() } = options ?? {};
  const posts = await getCollection(
    "blog",
    (entry) =>
      entry.id.startsWith(`${locale}/`) && (includeUnpublished || isPublishedBlogPost(entry, now)),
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
