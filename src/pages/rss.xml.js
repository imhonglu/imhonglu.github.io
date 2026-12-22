import rss from "@astrojs/rss";
import { getCollection } from "astro:content";

import {
  isPublishedBlogPost,
  isSupportedBlogPost,
} from "../domains/blog/utils/get-localized-blog-posts";
import { useTranslations } from "../i18n/utils/use-translations";

/** @param {{ site: URL }} context */
export async function GET(context) {
  const now = new Date();
  const posts = (await getCollection("blog"))
    .filter((post) => isSupportedBlogPost(post) && isPublishedBlogPost(post, now))
    .sort(
      (a, b) =>
        (b.data.publishedAt ?? b.data.createdAt).valueOf() -
        (a.data.publishedAt ?? a.data.createdAt).valueOf(),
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
