import { type CollectionEntry, getCollection } from "astro:content";
import { LANGUAGES } from "../i18n/consts";

type Locale = keyof typeof LANGUAGES;

export function isSupportedBlogPost(
  entry: Pick<CollectionEntry<"blog">, "id">,
) {
  return Object.hasOwn(LANGUAGES, entry.id.split("/")[0]);
}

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

export async function getPublishedBlogPostLocales(
  slug: string,
  options?: { now?: Date },
): Promise<Locale[]> {
  const { now = new Date() } = options ?? {};
  const posts = await getCollection("blog");
  return (Object.keys(LANGUAGES) as Locale[]).filter((locale) =>
    posts.some(
      (entry) =>
        entry.id === `${locale}/${slug}` && isPublishedBlogPost(entry, now),
    ),
  );
}

export async function getLocalizedBlogPosts(
  locale: string,
  options?: { includeUnpublished?: boolean; now?: Date },
) {
  const { includeUnpublished = false, now = new Date() } = options ?? {};
  const posts = await getCollection(
    "blog",
    (entry) =>
      entry.id.startsWith(`${locale}/`) &&
      (includeUnpublished || isPublishedBlogPost(entry, now)),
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
