import { getCollection } from "astro:content";
import rss from "@astrojs/rss";
import { useTranslations } from "../i18n/utils/use-translations";
import { isPublishedBlogPost } from "../utils/get-localized-blog-posts";

export async function GET(context) {
  const posts = (await getCollection("blog"))
    .filter((post) => isPublishedBlogPost(post))
    .sort(
      (a, b) =>
        (b.data.publishedAt ?? b.data.createdAt).valueOf() -
        (a.data.publishedAt ?? a.data.createdAt).valueOf(),
    );
  const t = useTranslations("en");

  return rss({
    title: t("title"),
    description: t("description"),
    site: context.site,
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.publishedAt ?? post.data.createdAt,
      link: `/${post.id}/`,
    })),
  });
}
