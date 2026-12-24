import type { CollectionEntry } from "astro:content";

import { LANGUAGES } from "../../../i18n/consts";

/** 글 ID의 첫 경로가 지원 언어 코드인지 확인합니다. */
export function isSupportedBlogPost(entry: Pick<CollectionEntry<"blog">, "id">) {
  return Object.hasOwn(LANGUAGES, entry.id.split("/")[0]);
}
