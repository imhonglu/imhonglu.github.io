import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const emptyToUndefined = (value: unknown) =>
  value === null || value === "" ? undefined : value;

export const blogSchema = z.object({
  title: z.string(),
  description: z.string(),
  createdAt: z.preprocess(emptyToUndefined, z.coerce.date()),
  updatedAt: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  publishedAt: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  heroImage: z.string().optional(),
});

const blog = defineCollection({
  loader: glob({ base: "./src/content/blog", pattern: "**/*.{md,mdx}" }),
  schema: blogSchema,
});

const about = defineCollection({
  loader: glob({ base: "./src/content/about", pattern: "**/*.{md,mdx}" }),
});

export const collections = { blog, about };
