import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/search/route";
import { getPostsByTagSlug } from "@/lib/content/repository";
import { searchContent } from "@/lib/content/search";
import { tokenize } from "@/lib/content/search-index";

describe("全文搜索", () => {
  it("中英分词兼容单字、双字和完整技术标识符", () => {
    expect(tokenize("二次元 .NET time_bucket slmgr OSC 7 Win11 acg-blog")).toEqual(expect.arrayContaining([
      "二", "次", "元", "二次", "次元", ".net", "time_bucket", "slmgr", "osc 7", "win11", "acg-blog",
    ]));
  });

  it.each([
    ["Win11", "Win11激活"],
    ["slmgr", "Win11激活"],
    ["激活", "Win11激活"],
    ["终端", "Win11激活"],
  ])("真实索引首位命中 %s", (query, slug) => {
    const hit = searchContent({ query }).hits[0];
    expect(hit).toBeDefined();
    expect(hit.slug).toBe(slug);
    expect(hit.highlights.some(([a, b]) => hit.snippet.slice(a, b).toLowerCase().includes(query.toLowerCase()))).toBe(true);
  });

  it("已清理的早报示例不再出现在搜索索引中", () => {
    for (const removedQuery of ["每日快报", "国内要闻", "国际视野"]) {
      expect(searchContent({ query: removedQuery }).total).toBe(0);
    }
  });

  it("前端可按 UTF-16 边界拆分纯文本，标签筛选、分页及重复参数稳定", async () => {
    for (const query of ["Win11", "slmgr", "激活", "正版", "kms"]) {
      for (const hit of searchContent({ query, pageSize: 30 }).hits) {
        expect(hit.snippet).not.toMatch(/<mark\b|<span class=/i);
        let previous = 0;
        for (const [start, end] of hit.highlights) {
          expect(start).toBeGreaterThanOrEqual(previous);
          expect(end).toBeGreaterThan(start);
          expect(end).toBeLessThanOrEqual(hit.snippet.length);
          expect(hit.snippet.slice(start, end).isWellFormed()).toBe(true);
          previous = end;
        }
      }
    }
    const response = await GET(new Request("https://blog.test/api/search?q=slmgr&q=其他&tag=激活&tag=不存在&pageSize=1&pageSize=6&page=1"));
    const result = await response.json();
    expect(result).toMatchObject({ query: "slmgr", tag: "activation", pageSize: 1, page: 1 });
    expect(result.hits).toHaveLength(1);
    expect(result.hits[0].slug).toBe("Win11激活");
    expect(result.hits[0].tags).toContainEqual(expect.objectContaining({ slug: "activation" }));
  });

  it("约束查询长度与页大小，无关键词时可按标签、分类浏览", () => {
    expect(searchContent({ query: ["字".repeat(101), "x"], pageSize: "500" })).toMatchObject({ query: "字".repeat(100), pageSize: 30 });
    expect(searchContent({ query: "a".repeat(99) + "🪐" }).query.isWellFormed()).toBe(true);
    expect(searchContent({ query: "", pageSize: "-5", page: "x" })).toMatchObject({ hits: [], pageSize: 1, page: 1 });
    const byTag = searchContent({ tag: ["激活", "不存在"] });
    expect(byTag.total).toBe(getPostsByTagSlug("activation").length);
    expect(byTag.hits.every(h => !h.highlights.length)).toBe(true);
    const byCategory = searchContent({ category: "tech" });
    expect(byCategory.total).toBeGreaterThanOrEqual(1);
    expect(byCategory.hits.every(h => h.category.slug === "tech")).toBe(true);
    expect(searchContent({ category: "unknown" }).total).toBe(0);
  });
});
