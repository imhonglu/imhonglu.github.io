import type { Locale } from "../../../i18n/consts";
import { getLocalizedBlogPosts } from "./get-localized-blog-posts";

/** 홈에 표시할 최신 발행 글의 링크, 제목과 날짜를 기본 5건까지 반환합니다. */
export async function getHomeWritingItems(
  locale: Locale,
  options?: { limit?: number; now?: Date },
) {
  const { limit = 5, now } = options ?? {};
  const posts = await getLocalizedBlogPosts(locale, { now });

  return posts.slice(0, limit).map((post) => ({
    href: `/${post.id}/`,
    title: post.data.title,
    date: post.data.publishedAt ?? post.data.createdAt,
  }));
}
