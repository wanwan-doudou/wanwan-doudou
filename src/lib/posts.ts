import * as content from "./content/repository";
import { searchContent } from "./content/search";
import type { PostSummary } from "./content/types";

function legacyMeta(post: PostSummary) {
  return {
    slug: post.slug, title: post.title, date: post.date, excerpt: post.excerpt,
    tags: post.tags.map(tag => tag.name), categories: [post.category.name], preview: post.cover,
    top: post.top, readingTime: post.reading.label,
  };
}
export interface PostMeta {
  slug: string; title: string; date: string; excerpt: string; tags: string[]; categories: string[];
  preview?: string; top?: boolean; readingTime: string;
}
export interface Post extends PostMeta { content: string }
export { getPostSlugs } from "./content/repository";

export async function getAllTags() {
  return content.getAllTags().map(({ name, count }) => ({ name, count }));
}
export async function getPostMetaBySlug(slug: string): Promise<PostMeta | null> {
  const post = content.getPostBySlug(slug);
  return post && legacyMeta(post);
}
export async function getPostBySlug(slug: string): Promise<Post | null> {
  const post = content.getPostBySlug(slug);
  return post && { ...legacyMeta(post), content: post.html };
}
export async function getAllPosts(page = 1, limit = 10) {
  const result = content.getPaginatedPosts({ page, pageSize: limit });
  return { ...result, posts: result.posts.map(legacyMeta) };
}
export async function getPostsByTag(tag: string) {
  const resolved = content.resolveTagParam(tag);
  return resolved ? content.getPostsByTagSlug(resolved.tag.slug).map(legacyMeta) : [];
}
export async function searchPosts(query: string) {
  const first = searchContent({ query, pageSize: 30 });
  const hits = [...first.hits];
  for (let page = 2; page <= first.totalPages; page++) hits.push(...searchContent({ query, page, pageSize: 30 }).hits);
  return hits.map(hit => legacyMeta(content.getSummaryById(hit.postId)!));
}
export async function getArchives() {
  return content.getArchives().map(year => ({ ...year, months: year.months.map(month => ({ ...month, posts: month.posts.map(legacyMeta) })) }));
}
export async function getRecentPosts(limit = 5) {
  return content.getRecentPosts(limit).map(legacyMeta);
}
export async function getRandomPosts(limit = 5) {
  const posts = content.getAllPostsMeta();
  for (let i = posts.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [posts[i], posts[j]] = [posts[j], posts[i]];
  }
  return posts.slice(0, limit).map(legacyMeta);
}
export async function getPostNeighbors(slug: string) {
  const neighbors = content.getPostBySlug(slug)?.neighbors;
  return {
    prev: neighbors?.prev ? legacyMeta(content.getSummaryById(neighbors.prev.id)!) : null,
    next: neighbors?.next ? legacyMeta(content.getSummaryById(neighbors.next.id)!) : null,
  };
}
