import { z } from "zod";
import { getContentStats, isPublishedPostId } from "@/lib/content/repository";
import type { PostMetricsSnapshot, SiteStatsSnapshot } from "@/lib/content/types";
import { assertSameOrigin, readJson, RequestError, visitorId, writeIdentity } from "@/lib/security/request";
import type { MetricsStore, PostCounts } from "./contract";
import { getMetricsStore, useMemoryStore } from "./store";

const viewInput = z.discriminatedUnion("scope", [
  z.strictObject({ scope: z.literal("site"), postId: z.string().min(1).optional() }),
  z.strictObject({ scope: z.literal("post"), postId: z.string().min(1) }),
]);
function published(id: string) {
  if (!isPublishedPostId(id)) throw new RequestError(404, "文章未发布");
}
function json(data: unknown, status = 200, cookie?: string) {
  const headers = new Headers({ "Cache-Control": "private, no-store", Vary: "Cookie" });
  if (cookie) headers.set("Set-Cookie", cookie);
  if (status === 429) headers.set("Retry-After", String(60 - Math.floor(Date.now() / 1000) % 60));
  return Response.json(data, { status, headers });
}
async function respond(run: () => Promise<Response>) {
  try { return await run(); }
  catch (error) {
    if (error instanceof RequestError) return json({ error: error.message }, error.status);
    console.error("读取或写入统计失败", error instanceof Error ? error.message : error);
    return json({ error: "统计服务暂不可用" }, 503);
  }
}
async function withStore<T>(run: (store: MetricsStore) => Promise<T>): Promise<T> {
  const store = getMetricsStore();
  try { return await run(store); }
  catch (error) {
    const e = error as NodeJS.ErrnoException & { errcode?: number };
    // SQLite 扩展错误码的低八位是主错误码。锁竞争等临时错误须保留持久化数据。
    if (store.mode === "sqlite" && (["EACCES", "EPERM", "EROFS", "ENOSPC", "ENOTDIR", "EEXIST"].includes(e.code ?? "") ||
      [3, 8, 10, 13, 14].includes((e.errcode ?? 0) & 255))) return run(useMemoryStore(error));
    throw error;
  }
}
async function siteSnapshot(store: MetricsStore): Promise<SiteStatsSnapshot> {
  const counts = await store.readSite();
  const { totalPosts, totalWords } = getContentStats();
  return { ...counts, value: counts.totalViews, postCount: totalPosts, totalWords, storageMode: store.mode, asOf: new Date().toISOString() };
}
function postSnapshot(store: MetricsStore, postId: string, counts: PostCounts): PostMetricsSnapshot {
  return { postId, ...counts, storageMode: store.mode, asOf: new Date().toISOString() };
}
export function readSiteStats() {
  return respond(async () => json(await withStore(siteSnapshot)));
}
export function readPostStats(request: Request, id: string) {
  return respond(async () => {
    published(id);
    return json(await withStore(async store => postSnapshot(store, id, await store.readPost(id, visitorId(request) ?? ""))));
  });
}

type Change = (store: MetricsStore, visitor: string, now: number) => Promise<SiteStatsSnapshot | PostMetricsSnapshot>;
async function write(request: Request, change: Change) {
  const { visitor, cookie, rateKey } = writeIdentity(request);
  const now = Date.now();
  return withStore(async store => {
    if (!await store.allowWrite(rateKey, now)) throw new RequestError(429, "请求过于频繁");
    return json(await change(store, visitor, now), 200, cookie);
  });
}
export function reportView(request: Request) {
  return respond(async () => {
    assertSameOrigin(request);
    const body = viewInput.safeParse(await readJson(request));
    if (!body.success) throw new RequestError(400, "无效浏览统计参数");
    if (body.data.postId !== undefined) published(body.data.postId);
    const id = body.data.scope === "post" ? body.data.postId : null;
    return write(request, async (store, visitor, now) => {
      await store.recordView(id, visitor, now);
      return id ? postSnapshot(store, id, await store.readPost(id, visitor)) : siteSnapshot(store);
    });
  });
}
export function changeLike(request: Request, id: string, liked: boolean) {
  return respond(async () => {
    assertSameOrigin(request);
    published(id);
    const body = await readJson(request, true);
    if (body !== undefined && !z.strictObject({}).safeParse(body).success) throw new RequestError(400, "点赞请求无需参数");
    return write(request, async (store, visitor) => postSnapshot(store, id, await store.setLike(id, visitor, liked)));
  });
}
