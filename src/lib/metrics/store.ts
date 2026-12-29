import { mkdirSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { siteConfig } from "@/config/site";
import { RATE_LIMIT, viewBucket, type MetricsStore, type SiteCounts, type PostCounts } from "./contract";
import { UpstashRedisMetricsStore } from "./redis";
import { SqliteMetricsStore } from "./sqlite";

export type { MetricsStore } from "./contract";

export class MemoryMetricsStore implements MetricsStore {
  readonly mode = "memory";
  private siteViews = 0;
  private totalLikes = 0;
  private readonly postViews = new Map<string, number>();
  private readonly likes = new Map<string, Set<string>>();
  private readonly seen = new Map<string, number>();
  private readonly limits = new Map<string, number>();
  private minute = -1;

  readSite(): SiteCounts { return { totalViews: this.siteViews, totalLikes: this.totalLikes }; }
  readPost(postId: string, visitor: string): PostCounts {
    const likes = this.likes.get(postId);
    return { views: this.postViews.get(postId) ?? 0, likes: likes?.size ?? 0, liked: likes?.has(visitor) ?? false };
  }
  recordView(postId: string | null, visitor: string, now: number) {
    const { until } = viewBucket(postId, now);
    const key = JSON.stringify([postId, visitor]);
    if ((this.seen.get(key) ?? 0) > now) return;
    this.seen.set(key, until);
    if (postId) this.postViews.set(postId, (this.postViews.get(postId) ?? 0) + 1);
    else this.siteViews++;
  }
  setLike(postId: string, visitor: string, liked: boolean) {
    const likes = this.likes.get(postId) ?? new Set<string>();
    if (liked && !likes.has(visitor)) { likes.add(visitor); this.totalLikes++; }
    if (!liked && likes.delete(visitor)) this.totalLikes--;
    if (likes.size) this.likes.set(postId, likes);
    else this.likes.delete(postId);
    return this.readPost(postId, visitor);
  }
  allowWrite(key: string, now: number) {
    const minute = Math.floor(now / 60_000);
    if (minute !== this.minute) {
      this.minute = minute;
      this.limits.clear();
      for (const [id, until] of this.seen) if (until <= now) this.seen.delete(id);
    }
    const count = (this.limits.get(key) ?? 0) + 1;
    this.limits.set(key, count);
    return count <= RATE_LIMIT;
  }
}

const runtime = globalThis as typeof globalThis & { blogMetricsStore?: MetricsStore };
export function getMetricsStore(): MetricsStore {
  if (runtime.blogMetricsStore) return runtime.blogMetricsStore;
  let store: MetricsStore;
  // 兼容标准 Upstash 环境变量与 Vercel Storage / Marketplace 自动注入的 KV_REST_API_* 变量名
  const url =
    process.env.UPSTASH_REDIS_REST_URL?.trim() ||
    process.env.KV_REST_API_URL?.trim();
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
    process.env.KV_REST_API_TOKEN?.trim();
  if (url && token) store = new UpstashRedisMetricsStore(url, token, siteConfig.siteId);
  else {
    try {
      const sqlite = process.getBuiltinModule?.("node:sqlite") as { DatabaseSync: typeof DatabaseSync } | undefined;
      if (!sqlite?.DatabaseSync) throw new Error("当前 Node 环境未提供 SQLite");
      const file = process.env.METRICS_DB_PATH || path.join(process.cwd(), ".data/telemetry.sqlite");
      store = new SqliteMetricsStore(file, (readOnly) => {
        if (!readOnly && file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
        return new sqlite.DatabaseSync(file, { readOnly });
      });
    } catch (error) {
      return useMemoryStore(error);
    }
  }
  return runtime.blogMetricsStore = store;
}

export function useMemoryStore(error: unknown) {
  if (runtime.blogMetricsStore?.mode === "memory") return runtime.blogMetricsStore;
  console.warn("本地统计存储不可用，已切换为进程内存。", error instanceof Error ? error.message : error);
  return runtime.blogMetricsStore = new MemoryMetricsStore();
}
