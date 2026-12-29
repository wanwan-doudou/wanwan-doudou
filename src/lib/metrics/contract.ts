import type { StorageMode } from "@/lib/content/types";

export interface PostCounts { views: number; likes: number; liked: boolean }
export interface SiteCounts { totalViews: number; totalLikes: number }
type Result<T> = T | Promise<T>;

export interface MetricsStore {
  readonly mode: StorageMode;
  readSite(): Result<SiteCounts>;
  readPost(postId: string, visitor: string): Result<PostCounts>;
  recordView(postId: string | null, visitor: string, now: number): Result<void>;
  setLike(postId: string, visitor: string, liked: boolean): Result<PostCounts>;
  allowWrite(key: string, now: number): Result<boolean>;
}

export const RATE_LIMIT = 60;
export function viewBucket(postId: string | null, now: number) {
  const duration = (postId ? 60 : 30) * 60_000;
  const bucket = Math.floor(now / duration);
  return { bucket, until: (bucket + 1) * duration };
}
