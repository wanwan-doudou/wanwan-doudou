import { createHash } from "node:crypto";
import { RATE_LIMIT, viewBucket, type MetricsStore, type PostCounts, type SiteCounts } from "./contract";

export class UpstashRedisMetricsStore implements MetricsStore {
  readonly mode = "redis";
  private readonly prefix: string;
  constructor(private readonly url: string, private readonly token: string, site: string) {
    this.prefix = "blog:{" + createHash("sha256").update(site).digest("hex").slice(0, 20) + "}:";
  }
  private async command(...args: Array<string | number>): Promise<unknown> {
    const res = await fetch(this.url, {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3500),
      headers: { Authorization: "Bearer " + this.token, "Content-Type": "application/json" }, body: JSON.stringify(args),
    });
    if (!res.ok) { await res.body?.cancel(); throw new Error(`Redis HTTP ${res.status}`); }
    const body = await res.json() as { result?: unknown; error?: string };
    if (body.error || !Object.hasOwn(body, "result")) throw new Error("Redis 命令失败");
    return body.result;
  }
  private async counts(command: Promise<unknown>, length: number): Promise<number[]> {
    const values = await command;
    if (!Array.isArray(values) || values.length !== length) throw new Error("Redis 统计响应无效");
    return values.map(value => {
      const count = value === null ? 0 : Number(value);
      if (!Number.isSafeInteger(count) || count < 0) throw new Error("Redis 计数无效");
      return count;
    });
  }
  async readSite(): Promise<SiteCounts> {
    const [totalViews, totalLikes] = await this.counts(this.command("HMGET", this.prefix + "stats", "views", "likes"), 2);
    return { totalViews, totalLikes };
  }
  async readPost(postId: string, visitor: string): Promise<PostCounts> {
    const post = this.prefix + "post:" + postId;
    const [views, likes, liked] = await this.counts(this.command("EVAL",
      "return {redis.call('HGET',KEYS[1],'views') or 0, redis.call('SCARD',KEYS[2]), redis.call('SISMEMBER',KEYS[2],ARGV[1])}",
      2, post, post + ":likes", visitor), 3);
    return { views, likes, liked: Boolean(liked) };
  }
  async recordView(postId: string | null, visitor: string, now: number) {
    const { until, bucket } = viewBucket(postId, now);
    const counter = this.prefix + (postId ? "post:" + postId : "stats");
    await this.command("EVAL",
      "if redis.call('SET',KEYS[1],1,'NX','PX',ARGV[1]) then return redis.call('HINCRBY',KEYS[2],'views',1) end return 0",
      2, `${counter}:seen:${bucket}:${visitor}`, counter, until - now);
  }
  async setLike(postId: string, visitor: string, liked: boolean) {
    const post = this.prefix + "post:" + postId;
    const [views, likes] = await this.counts(this.command("EVAL",
      "if redis.call(ARGV[1],KEYS[1],ARGV[2]) == 1 then redis.call('HINCRBY',KEYS[2],'likes',ARGV[3]) end " +
      "return {redis.call('HGET',KEYS[3],'views') or 0,redis.call('SCARD',KEYS[1])}",
      3, post + ":likes", this.prefix + "stats", post, liked ? "SADD" : "SREM", visitor, liked ? 1 : -1), 2);
    return { views, likes, liked };
  }
  async allowWrite(key: string, now: number) {
    const count = await this.command("EVAL",
      "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end return n",
      1, `${this.prefix}rate:${Math.floor(now / 60_000)}:${key}`, 60_000 - now % 60_000);
    if (typeof count !== "number") throw new Error("Redis 限流响应无效");
    return count <= RATE_LIMIT;
  }
}
