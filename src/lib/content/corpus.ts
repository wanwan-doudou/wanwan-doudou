import type {
  ArchiveYearGroup, CategoryWithCount, ContentStats, PostSummary, TagWithCount,
} from "./types";

export interface ContentManifest {
  contentVersion: string;
  posts: PostSummary[];
  tags: TagWithCount[];
  categories: CategoryWithCount[];
  archives: ArchiveYearGroup[];
  stats: ContentStats;
  aliasMap: Record<string, string>;
}

export interface SectionText {
  headingId?: string;
  headingText?: string;
  body: string;
}

export function compareSlug(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function byChronology(a: PostSummary, b: PostSummary): number {
  return b.dateTimestamp - a.dateTimestamp || compareSlug(a.id, b.id);
}

export function groupArchives(chronological: PostSummary[]): ArchiveYearGroup[] {
  const groups: ArchiveYearGroup[] = [];
  for (const post of chronological) {
    const year = post.date.slice(0, 4);
    const month = post.date.slice(5, 7);
    let group = groups.at(-1);
    if (group?.year !== year) {
      group = { year, count: 0, months: [] };
      groups.push(group);
    }
    let bucket = group.months.at(-1);
    if (bucket?.month !== month) {
      bucket = { month, posts: [] };
      group.months.push(bucket);
    }
    group.count++;
    bucket.posts.push(post);
  }
  return groups;
}
