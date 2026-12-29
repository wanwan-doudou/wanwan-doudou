import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DatabaseSync } from "node:sqlite";
import { GET as site } from "@/app/api/visitor-count/route";
import { POST as view } from "@/app/api/metrics/view/route";
import { GET as post } from "@/app/api/metrics/posts/[id]/route";
import { PUT, DELETE } from "@/app/api/metrics/posts/[id]/like/route";
import { getAllPostsMeta, getContentStats } from "@/lib/content/repository";
import { siteConfig } from "@/config/site";
import { RATE_LIMIT, type MetricsStore } from "@/lib/metrics/contract";
import { getMetricsStore, MemoryMetricsStore } from "@/lib/metrics/store";
import { SqliteMetricsStore } from "@/lib/metrics/sqlite";
import { UpstashRedisMetricsStore } from "@/lib/metrics/redis";

const root = "https://blog.example";
const published = getAllPostsMeta()[0].id;
const context = (id = published) => ({ params: Promise.resolve({ id }) });
const sqlite = process.getBuiltinModule?.("node:sqlite") as { DatabaseSync: typeof DatabaseSync } | undefined;
const runtime = globalThis as typeof globalThis & { blogMetricsStore?: MetricsStore };
let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "blog-metrics-"));
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
  vi.stubEnv("KV_REST_API_URL", "");
  vi.stubEnv("KV_REST_API_TOKEN", "");
  vi.stubEnv("METRICS_DB_PATH", path.join(dir, "new", "metrics.sqlite"));
  delete runtime.blogMetricsStore;
});
afterEach(() => {
  if (runtime.blogMetricsStore instanceof SqliteMetricsStore) runtime.blogMetricsStore.close();
  delete runtime.blogMetricsStore;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  fs.rmSync(dir, { recursive: true, force: true });
});
function request(method: string, body?: unknown, cookie?: string, headers?: HeadersInit) {
  const h = new Headers({ origin: root, ...headers });
  if (cookie) h.set("Cookie", cookie);
  if (body !== undefined) h.set("Content-Type", "application/json");
  return new Request(root + "/api/metrics", { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
}

describe("统计 HTTP 路由", () => {
  it("GET 即使带旧 hit 参数也只读，首次访问不创建数据库和 Cookie", async () => {
    for (let i = 0; i < 2; i++) {
      const res = await site(new Request(root + "/api/visitor-count?action=hit"));
      expect(res.headers.get("set-cookie")).toBeNull();
      expect(await res.json()).toMatchObject({
        value: 0,
        totalViews: 0,
        totalLikes: 0,
        postCount: getAllPostsMeta().length,
        totalWords: getContentStats().totalWords,
      });
    }
    expect(await (await post(request("GET"), context())).json()).toMatchObject({ views: 0, likes: 0, liked: false });
    expect(fs.existsSync(path.join(dir, "new"))).toBe(false);
  });
  it("并发重复访问、设置点赞、取消点赞与跨路由读取都对同一匿名身份幂等", async () => {
    const initial = await view(request("POST", { scope: "site" }));
    expect(await initial.json()).toMatchObject({ value: 1, totalViews: 1 });
    const cookie = initial.headers.get("set-cookie")!;
    expect(cookie).toMatch(/HttpOnly; SameSite=Lax/);
    expect(cookie).toContain("; Secure");
    const id = cookie.split(";")[0];
    const makeView = () => view(request("POST", { scope: "post", postId: published }, id));
    const responses = await Promise.all(Array.from({ length: 5 }, makeView));
    for (const res of responses) expect(await res.json()).toMatchObject({ postId: published, views: 1, likes: 0, liked: false });
    expect(await (await view(request("POST", { scope: "site" }, id))).json()).toMatchObject({ value: 1 });
    for (const res of await Promise.all([PUT(request("PUT", undefined, id), context()), PUT(request("PUT", {}, id), context())])) {
      expect(await res.json()).toMatchObject({ views: 1, likes: 1, liked: true });
    }
    expect(await (await site(request("GET"))).json()).toMatchObject({ totalLikes: 1, value: 1 });
    expect(await (await post(request("GET", undefined, id), context())).json()).toMatchObject({ likes: 1, liked: true });
    expect(await (await post(request("GET"), context())).json()).toMatchObject({ likes: 1, liked: false });
    for (const res of await Promise.all([DELETE(request("DELETE", undefined, id), context()), DELETE(request("DELETE", undefined, id), context())])) {
      expect(await res.json()).toMatchObject({ likes: 0, liked: false });
    }
    expect(await (await site(request("GET"))).json()).toMatchObject({ totalLikes: 0, value: 1 });
  });
  it("校验同源、JSON、流式字节上限及发布 ID，拒绝的请求不计数", async () => {
    const url = root + "/api/metrics/view";
    const payload = JSON.stringify({ scope: "site" });
    const rejectedOrigins: Record<string, string>[] = [{}, { Origin: "null" }, { Origin: "https://else.example", Referer: root }, { Referer: root + ".other/a" }];
    for (const headers of rejectedOrigins) {
      expect((await view(new Request(url, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: payload }))).status).toBe(403);
    }
    expect((await view(new Request(url, { method: "POST", headers: { origin: root }, body: payload }))).status).toBe(415);
    expect((await view(new Request(url, { method: "POST", headers: { origin: root, "Content-Type": "application/json" }, body: "{" }))).status).toBe(400);
    expect((await view(request("POST", { scope: "x" }))).status).toBe(400);
    expect((await view(request("POST", { scope: "post" }))).status).toBe(400);
    expect((await view(request("POST", { scope: "post", postId: "missing" }))).status).toBe(404);
    expect((await view(request("POST", { scope: "site", postId: "missing" }))).status).toBe(404);
    expect((await post(request("GET"), context("missing"))).status).toBe(404);
    expect((await PUT(request("PUT"), context("missing"))).status).toBe(404);
    expect((await DELETE(request("DELETE", undefined, undefined, { origin: "https://else.example" }), context())).status).toBe(403);
    expect((await view(request("POST", { value: "字".repeat(1000) }))).status).toBe(413);
    expect((await view(request("POST", { scope: "site" }, undefined, { "Content-Length": "9000" }))).status).toBe(413);
    expect(await (await site(request("GET"))).json()).toMatchObject({ value: 0 });
    expect((await view(new Request(url, { method: "POST", headers: { referer: root + "/p", "content-type": "application/json; charset=utf-8" }, body: payload }))).status).toBe(200);
  });
  it("过量写入返回 429，读取仍可用", async () => {
    runtime.blogMetricsStore = new MemoryMetricsStore();
    const cookie = "blog_visitor=00000000-0000-4000-8000-000000000001";
    vi.spyOn(Date, "now").mockReturnValue(3600_000);
    for (let i = 0; i < RATE_LIMIT; i++) expect((await view(request("POST", { scope: "site" }, cookie))).status).toBe(200);
    const limited = await view(request("POST", { scope: "site" }, cookie));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("60");
    expect((await site(request("GET"))).status).toBe(200);
  });
  it("Next 内部 URL 与浏览器 Host 不同时，校验真实主机、协议与端口", async () => {
    const target = "http://localhost:41391/api/metrics/view";
    const write = (headers: Record<string, string>) => view(new Request(target, {
      method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify({ scope: "site" }),
    }));
    expect((await write({ host: "127.0.0.1:41391", origin: "http://127.0.0.1:41391" })).status).toBe(200);
    const prod = await write({ host: new URL(siteConfig.url).host, origin: siteConfig.url });
    expect(prod.status).toBe(200);
    if (siteConfig.url.startsWith("https:")) expect(prod.headers.get("set-cookie")).toContain("; Secure");
    expect((await write({ host: "127.0.0.1:41391", origin: "http://127.0.0.1:41390" })).status).toBe(403);
    expect((await write({ host: "127.0.0.1:41391", origin: "http://else.example", "x-forwarded-host": "else.example" })).status).toBe(403);
    expect((await write({ host: "localhost@else.example", origin: "http://else.example" })).status).toBe(403);
  });
  it("不可写路径回退到共享内存，后续读取保留本次计数", async () => {
    const file = path.join(dir, "file");
    fs.writeFileSync(file, "");
    vi.stubEnv("METRICS_DB_PATH", path.join(file, "bad.sqlite"));
    const report = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await (await view(request("POST", { scope: "site" }))).json()).toMatchObject({ storageMode: "memory", value: 1 });
    expect(await (await site(request("GET"))).json()).toMatchObject({ storageMode: "memory", value: 1 });
    expect(report).toHaveBeenCalled();
  });
});

describe("存储适配器", () => {
  it("SQLite WAL 持久化跨连接去重，内存适配器具有一致的桶边界", async () => {
    const file = path.join(dir, "wal.sqlite");
    const stores: MetricsStore[] = [new MemoryMetricsStore()];
    if (sqlite) stores.push(new SqliteMetricsStore(file, readOnly => new sqlite.DatabaseSync(file, { readOnly })));
    for (const store of stores) {
      for (const now of [0, 1, 30 * 60_000, 60 * 60_000]) {
        await store.recordView(null, "v", now);
        await store.recordView("p", "v", now);
      }
      await store.setLike("p", "v", true);
      expect(await store.readSite()).toEqual({ totalViews: 3, totalLikes: 1 });
      expect(await store.readPost("p", "v")).toEqual({ views: 2, likes: 1, liked: true });
      if (store instanceof SqliteMetricsStore && sqlite) {
        const connection = new sqlite.DatabaseSync(file, { readOnly: true });
        expect(connection.prepare("PRAGMA journal_mode").get()?.journal_mode).toBe("wal");
        connection.close();
        const other = new SqliteMetricsStore(file, readOnly => new sqlite.DatabaseSync(file, { readOnly }));
        expect(other.readSite()).toEqual(store.readSite());
        other.recordView("p", "v", 60 * 60_000);
        expect(other.readPost("p", "v").views).toBe(2);
        other.close();
        store.close();
      }
    }
  });
  it("双环境变量选择 Redis，REST 契约使用原子命令与站点命名空间", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "fixture");
    const store = getMetricsStore();
    expect(store).toBeInstanceOf(UpstashRedisMetricsStore);
    const fetcher = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetcher);
    const result = (value: unknown) => fetcher.mockResolvedValueOnce(Response.json({ result: value }));
    result([null, "3"]);
    expect(await store.readSite()).toEqual({ totalViews: 0, totalLikes: 3 });
    result([4, 2, 1]);
    expect(await store.readPost("p", "a")).toEqual({ views: 4, likes: 2, liked: true });
    result(1); await store.recordView("p", "a", 1);
    result([4, 3]); expect(await store.setLike("p", "a", true)).toMatchObject({ likes: 3, liked: true });
    result(61); expect(await store.allowWrite("k", 1)).toBe(false);
    const commands = fetcher.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    expect(commands.map(c => c[0])).toEqual(["HMGET", "EVAL", "EVAL", "EVAL", "EVAL"]);
    expect(commands[2][1]).toContain("'NX'");
    expect(commands[3][1]).toContain("HINCRBY");
    expect(commands[2][3]).toMatch(/^blog:\{[a-f0-9]+\}/);
    expect(fetcher.mock.calls[0][1]).toMatchObject({ redirect: "error", headers: { Authorization: "Bearer fixture" } });
    fetcher.mockResolvedValueOnce(Response.json({ error: "unavailable" }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await site(request("GET"))).status).toBe(503);
  });
  it("Vercel Storage 注入的 KV_REST_API_* 环境变量同样自动启用 Redis 持久化", () => {
    vi.stubEnv("KV_REST_API_URL", "https://kv.example");
    vi.stubEnv("KV_REST_API_TOKEN", "kv-token");
    const store = getMetricsStore();
    expect(store).toBeInstanceOf(UpstashRedisMetricsStore);
    expect(store.mode).toBe("redis");
  });
});
