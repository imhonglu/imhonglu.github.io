import rss from "@astrojs/rss";
import { getCollection } from "astro:content";

import { isPublishedBlogPost } from "../domains/blog/utils/is-published-blog-post";
import { isSupportedBlogPost } from "../domains/blog/utils/is-supported-blog-post";
import { sortBlogPosts } from "../domains/blog/utils/sort-blog-posts";
import { useTranslations } from "../i18n/utils/use-translations";

/** @param {{ site: URL }} context */
export async function GET(context) {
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
