import * as yaml from "js-yaml";
import { z } from "zod";

const nonempty = z.string().trim().min(1);
const segment = nonempty.refine(value =>
  value !== "." && value !== ".." && !/[/\\?#]/.test(value) &&
  Array.from(value).every(char => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127),
  "slug 或别名必须是单个 URL 路径段",
);
const list = z.union([nonempty, z.array(nonempty)]).transform(value =>
  typeof value === "string" ? [value] : value,
);

export function calendarDate(input: string | Date): string {
  const raw = input instanceof Date ? input.toISOString().slice(0, 10) : input;
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d)?$/.exec(raw);
  if (match) {
    const day = raw.slice(0, 10);
    const time = Date.parse(day + "T00:00:00Z");
    if (Number.isFinite(time) && new Date(time).toISOString().startsWith(day)) return day;
  }
  throw new Error(`无效日历日期 ${raw}`);
}

const day = z.union([nonempty, z.date()]).transform(calendarDate);

const metadata = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9_-]*$/).optional(),
  slug: segment,
  aliases: z.array(segment).default([]),
  title: nonempty,
  date: day,
  updatedAt: day.optional(),
  categories: list.default([]),
  category: nonempty.optional(),
  tags: list.default([]),
  excerpt: z.string().optional(),
  description: z.string().optional(),
  preview: nonempty.optional(),
  cover: nonempty.optional(),
  top: z.boolean().default(false),
  featured: z.boolean().default(false),
  draft: z.boolean().default(false),
});

export function parseFrontmatter(source: string, filenameSlug: string) {
  const match = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m.exec(source);
  if (!match || match.index !== 0) throw new Error("缺少完整的 YAML frontmatter");
  const parsed = z.record(z.string(), z.unknown()).parse(yaml.load(match[1], { schema: yaml.CORE_SCHEMA }));
  const data = metadata.parse({ slug: filenameSlug, ...parsed });
  return { data, markdown: source.slice(match[0].length) };
}
