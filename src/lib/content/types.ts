export interface TaxonomyTerm {
  slug: string;
  name: string;
  description?: string;
  count?: number;
}

export interface TocItem {
  id: string;
  text: string;
  depth: 2 | 3 | 4;
}

export interface ReadingStats {
  cjkChars: number;
  latinWords: number;
  codeLines: number;
  totalWords: number;
  minutes: number;
  label: string;
}

export interface PostNavRef {
  id: string;
  slug: string;
  title: string;
  date: string;
  category: TaxonomyTerm;
  readingMinutes: number;
}

export interface RelatedPostRef {
  id: string;
  slug: string;
  title: string;
  date: string;
  excerpt: string;
  category: TaxonomyTerm;
  readingMinutes: number;
  reason: string;
  score: number;
}

export interface PostSummary {
  id: string;
  slug: string;
  aliases: string[];
  title: string;
  date: string;
  updatedAt?: string;
  dateTimestamp: number;
  excerpt: string;
  category: TaxonomyTerm;
  tags: TaxonomyTerm[];
  cover?: string;
  featured: boolean;
  top: boolean;
  draft: boolean;
  reading: ReadingStats;
  hasImages: boolean;
  hasTables: boolean;
  codeBlockCount: number;
}

export interface PostDetail extends PostSummary {
  html: string;
  rawMarkdown: string;
  toc: TocItem[];
  related: RelatedPostRef[];
  neighbors: {
    prev: PostNavRef | null;
    next: PostNavRef | null;
  };
}

export interface ArchiveMonthGroup {
  month: string;
  posts: PostSummary[];
}

export interface ArchiveYearGroup {
  year: string;
  count: number;
  months: ArchiveMonthGroup[];
}

export interface TagWithCount extends TaxonomyTerm {
  count: number;
  aliases: string[];
}

export interface CategoryWithCount extends TaxonomyTerm {
  count: number;
}

export interface ContentStats {
  totalPosts: number;
  totalWords: number;
  totalCodeBlocks: number;
  totalTags: number;
  totalCategories: number;
  yearsSpan: string;
  yearlyCounts: Array<{ year: string; count: number }>;
  contentVersion: string;
  builtAt: string;
}

export type SearchMatchField =
  | "title"
  | "tags"
  | "category"
  | "excerpt"
  | "heading"
  | "body";

export interface SearchHit {
  postId: string;
  slug: string;
  title: string;
  date: string;
  category: TaxonomyTerm;
  tags: TaxonomyTerm[];
  readingMinutes: number;
  score: number;
  matchedField: SearchMatchField;
  headingId?: string;
  headingText?: string;
  snippet: string;
  highlights: Array<[number, number]>;
}

export interface SearchResponse {
  query: string;
  category?: string;
  tag?: string;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  tookMs: number;
  hits: SearchHit[];
}

export type StorageMode = "sqlite" | "redis" | "memory";

export interface SiteStatsSnapshot {
  /** 兼容旧版客户端字段 */
  value: number;
  totalViews: number;
  totalLikes: number;
  postCount: number;
  totalWords: number;
  storageMode: StorageMode;
  asOf: string;
}

export interface PostMetricsSnapshot {
  postId: string;
  views: number;
  likes: number;
  liked: boolean;
  storageMode: StorageMode;
  asOf: string;
}

export type WallpaperCategory = "all" | "illustration" | "scenery";

export interface WallpaperItem {
  id: string;
  url: string;
  thumbUrl?: string;
  source: "curated" | "remote";
  category: Exclude<WallpaperCategory, "all">;
  title: string;
  credit?: string;
  sourceUrl?: string;
  width?: number;
  height?: number;
  resolution?: string;
}

export interface WallpaperResponse {
  items: WallpaperItem[];
  /** 兼容旧版客户端字段 */
  images: string[];
  sourceMode: "remote";
  degraded: boolean;
  asOf: string;
}
