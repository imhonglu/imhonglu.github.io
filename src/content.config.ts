import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { defineCollection } from "astro:content";

const emptyToUndefined = (value: unknown) => (value === null || value === "" ? undefined : value);

/** 블로그 글의 프런트매터를 검증하고 날짜 값을 Date 객체로 변환합니다. */
export const blogSchema = z.object({
  title: z.string(),
  description: z.string(),
  createdAt: z.preprocess(emptyToUndefined, z.coerce.date()),
  updatedAt: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  publishedAt: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  heroImage: z.string().optional(),
});

const blog = defineCollection({
  loader: glob({ base: "./src/content/blog", pattern: "**/*.md" }),
  schema: blogSchema,
});

const about = defineCollection({
  loader: glob({ base: "./src/content/about", pattern: "**/*.md" }),
});

/** Astro에 등록할 블로그 글과 소개 페이지 컬렉션입니다. */
export const collections = { blog, about };
