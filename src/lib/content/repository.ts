import manifestJson from "@/generated/content/manifest.json";
import detailsJson from "@/generated/content/posts-data.json";
import { siteConfig } from "@/config/site";
import { byChronology, groupArchives, type ContentManifest } from "./corpus";
import { safeDecodeParam } from "./urls";
import type {
  ArchiveYearGroup, CategoryWithCount, ContentStats, PostDetail, PostSummary, TagWithCount,
} from "./types";

const manifest = manifestJson as ContentManifest;
const details = detailsJson as unknown as Record<string, PostDetail>;
const chronological = [...manifest.posts].sort(byChronology);
const postsBySlug = new Map(manifest.posts.map(post => [post.slug, post]));
const postsById = new Map(manifest.posts.map(post => [post.id, post]));
const categories = new Map(manifest.categories.map(term => [term.slug, term]));
const tagAliases = new Map<string, TagWithCount>();
for (const tag of manifest.tags) {
  for (const alias of [tag.slug, tag.name, ...tag.aliases]) tagAliases.set(alias.normalize("NFC").toLowerCase(), tag);
}

export function getAllPostsMeta(): PostSummary[] {
  return [...manifest.posts];
}
export function getPostsByChronology(): PostSummary[] {
  return [...chronological];
}
export function getPaginatedPosts(options: { page?: number; pageSize?: number; category?: string } = {}): {
  posts: PostSummary[]; total: number; totalPages: number; currentPage: number; category?: CategoryWithCount;
} {
  const { page = 1, pageSize: requestedSize = siteConfig.postsPerPage } = options;
  const category = options.category ? categories.get(options.category) : undefined;
  const items = options.category ? manifest.posts.filter(post => post.category.slug === options.category) : manifest.posts;
  const pageSize = Number.isSafeInteger(requestedSize) && requestedSize > 0 ? requestedSize : siteConfig.postsPerPage;
  const totalPages = Math.ceil(items.length / pageSize);
  const currentPage = Math.max(1, Math.min(Number.isSafeInteger(page) ? page : 1, totalPages));
  const offset = (currentPage - 1) * pageSize;
  return { posts: items.slice(offset, offset + pageSize), total: items.length, totalPages, currentPage, category };
}
export function getFeaturedPosts(limit?: number): PostSummary[] {
  return manifest.posts.filter(post => post.featured).slice(0, limit === undefined ? undefined : Math.max(0, limit));
}
export function getRecentPosts(limit = 5): PostSummary[] {
  return chronological.slice(0, Math.max(0, limit));
}
export function getPostSlugs(): string[] {
  return [...postsBySlug.keys()];
}
export function getPostBySlug(slug: string): PostDetail | null {
  const post = postsBySlug.get(slug);
  return post ? details[post.id] : null;
}
export function getSummaryById(id: string): PostSummary | null {
  return postsById.get(id) ?? null;
}
export function resolvePostAlias(slugOrAlias: string): string | null {
  return Object.hasOwn(manifest.aliasMap, slugOrAlias) ? manifest.aliasMap[slugOrAlias] : null;
}
export function getAllTags(): TagWithCount[] {
  return [...manifest.tags];
}
export function getTagStaticParams(): string[] {
  return manifest.tags.map(tag => tag.slug);
}
export function resolveTagParam(param: string): { tag: TagWithCount; isCanonical: boolean } | null {
  const lookup = (value: string) => tagAliases.get(value.normalize("NFC").toLowerCase());
  const direct = lookup(param);
  if (direct) return { tag: direct, isCanonical: param === direct.slug };
  const decoded = safeDecodeParam(param);
  const tag = decoded !== param && lookup(decoded);
  return tag ? { tag, isCanonical: decoded === tag.slug } : null;
}
export function getPostsByTagSlug(tagSlug: string): PostSummary[] {
  return manifest.posts.filter(post => post.tags.some(tag => tag.slug === tagSlug));
}
export function getAllCategories(): CategoryWithCount[] {
  return [...manifest.categories];
}
export function getCategoryBySlug(slug: string): CategoryWithCount | null {
  return categories.get(slug) ?? null;
}
export function getArchives(categorySlug?: string): ArchiveYearGroup[] {
  return categorySlug ? groupArchives(chronological.filter(post => post.category.slug === categorySlug)) : [...manifest.archives];
}
export function getContentStats(): ContentStats {
  return manifest.stats;
}
export function isPublishedPostId(postId: string): boolean {
  return postsById.has(postId);
}
