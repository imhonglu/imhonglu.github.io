import { type CollectionEntry, getCollection } from "astro:content";

import { LANGUAGES, type Locale } from "../../../i18n/consts";
import { isValidLocale } from "../../../i18n/utils/is-valid-locale";
import { isPublishedBlogPost } from "./is-published-blog-post";
import { isSupportedBlogPost } from "./is-supported-blog-post";
import { sortBlogPosts } from "./sort-blog-posts";

/** 지정한 언어의 발행 글 경로와 각 글이 발행된 언어 목록을 최신 글부터 반환합니다. */
export async function getBlogPostPaths(locale: Locale, options?: { now?: Date }) {
  const { now = new Date() } = options ?? {};
  const entries = await getCollection("blog");
  const localesBySlug = new Map<string, Set<Locale>>();
  const posts: CollectionEntry<"blog">[] = [];

  for (const entry of entries) {
    if (!isSupportedBlogPost(entry) || !isPublishedBlogPost(entry, now)) {
      continue;
    }

    const separator = entry.id.indexOf("/");
    const language = entry.id.slice(0, separator);
    if (!isValidLocale(language)) {
      continue;
    }

    const slug = entry.id.slice(separator + 1);
    const locales = localesBySlug.get(slug) ?? new Set<Locale>();
    locales.add(language);
    localesBySlug.set(slug, locales);

    if (language === locale) {
      posts.push({ ...entry, id: slug });
    }
  }

  const languages = Object.keys(LANGUAGES).filter(isValidLocale);
  return sortBlogPosts(posts).map((post) => {
    const locales = localesBySlug.get(post.id);
    return {
      params: { slug: post.id },
      props: { post, alternateLocales: languages.filter((language) => locales?.has(language)) },
    };
  });
}
