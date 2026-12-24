import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { getCollection } from "astro:content";

import { isPublishedBlogPost } from "../domains/blog/utils/is-published-blog-post";
import { isSupportedBlogPost } from "../domains/blog/utils/is-supported-blog-post";
import { sortBlogPosts } from "../domains/blog/utils/sort-blog-posts";
import { useTranslations } from "../i18n/utils/use-translations";

/** 공개된 블로그 글을 RSS 피드로 반환합니다. */
export async function GET(context: APIContext) {
  if (!context.site) {
    throw new Error("Missing Astro site URL for RSS feed.");
  }

  const now = new Date();
  const posts = sortBlogPosts(
    (await getCollection("blog")).filter(
      (post) => isSupportedBlogPost(post) && isPublishedBlogPost(post, now),
    ),
  );
  const t = useTranslations("en");

  return rss({
    title: t("title"),
    description: t("blog.description"),
    site: context.site,
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.publishedAt ?? post.data.createdAt,
      link: `/${post.id}/`,
    })),
  });
}
