import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildContent, compileContent, readSources } from "@/lib/content/compiler";
import { calendarDate, parseFrontmatter } from "@/lib/content/frontmatter";
import { renderMarkdown } from "@/lib/content/markdown";
import * as repo from "@/lib/content/repository";
import { getAbsoluteUrl, getCategoryHref, getPageHref, getPostHref, getTagHref, safeDecodeParam } from "@/lib/content/urls";
import { siteConfig } from "@/config/site";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import { visit } from "unist-util-visit";

const source = (front: string, body = "正文") => "---\ntitle: 测试\ndate: 2024-02-29\n" + front + "\n---\n" + body;
const fixtures: string[] = [];
function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "blog-content-"));
  fixtures.push(dir);
  fs.mkdirSync(path.join(dir, "content/posts"), { recursive: true });
  fs.mkdirSync(path.join(dir, "public/images"), { recursive: true });
  return dir;
}
afterEach(() => {
  vi.unstubAllEnvs();
  for (const dir of fixtures.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("frontmatter 与日期", () => {
  it("支持 BOM、CRLF、多行 YAML、别名与标签，保留 Markdown 正文", () => {
    const front = [
      "description: |",
      "  一行摘要",
      "category: acg",
      "tags: 番剧",
      "aliases:",
      "  - 旧链接",
      "featured: true",
    ].join("\n");
    const result = parseFrontmatter("\uFEFF" + source(front, "正文\n---\n后文").replaceAll("\n", "\r\n"), "原名");
    expect(result.data).toMatchObject({
      description: "一行摘要\n",
      date: "2024-02-29",
      category: "acg",
      tags: ["番剧"],
      aliases: ["旧链接"],
      featured: true,
      slug: "原名",
    });
    expect(result.markdown).toBe("正文\r\n---\r\n后文");
    expect(calendarDate(new Date("2024-01-01T00:00:00Z"))).toBe("2024-01-01");
  });
  it.each(["2025-02-29", "2024-02-30", "2025-13-01", "2025-01-00", "2025-01-01 25:00:00", "today"])("拒绝坏日期 %s", value => {
    expect(() => calendarDate(value)).toThrow();
  });
  it("拒绝无 frontmatter、额外 YAML 类型、非法 slug 与字段类型", () => {
    for (const input of ["no yaml", "正文\n" + source(""), source("description: !unknown value"),
      source("top: yes"), source("slug: ../bad"), source("tags: [null]"), source("featured: 'yes'")]) {
      expect(() => parseFrontmatter(input, "post")).toThrow();
    }
  });
  it("三个时区中跨年归档和日历日均一致", () => {
    const first = repo.getArchives();
    for (const zone of ["Pacific/Kiritimati", "America/Los_Angeles", "Asia/Shanghai"]) {
      vi.stubEnv("TZ", zone);
      expect(calendarDate("2025-01-01 00:00:01")).toBe("2025-01-01");
      expect(calendarDate("2024-12-31 23:59:59")).toBe("2024-12-31");
      for (const group of repo.getArchives("tech")) for (const month of group.months) for (const p of month.posts) {
        expect(p.date.slice(0, 7)).toBe(group.year + "-" + month.month);
        expect(p.dateTimestamp).toBe(Date.parse(p.date + "T00:00:00Z"));
      }
      expect(repo.getArchives()).toEqual(first);
    }
  });
});

describe("Markdown 编译", () => {
  it("转义 HTML，限制 URL 协议，保留 GFM、锚点和可信的双主题高亮", async () => {
    const md = [
      "## 同名", "### 同名", "#### 小标题", "", "~~删除~~", "", "- [x] 完成", "", "|列|值|", "|---|---|", "|一|二|",
      "", "[](https://cdn.example/step.png?x=1)", "", "保留行内 [](https://cdn.example/inline.jpg)", "",
      "[站外](https://example.org) [站内](/about) [邮件](mailto:hi@example.org) [未知协议](custom:hello)", "",
      '<template title="示例">', "", "<class 'int'>", "",
      "```docker", "FROM node", "```", "", "```not-a-language", "<template>", "```",
    ].join("\n");
    const r = await renderMarkdown(md, "编译示例");
    expect(r.html).toContain("<del>删除</del>");
    expect(r.html).toMatch(/<input[^>]*type="checkbox"[^>]*>/);
    expect(r.html).toContain('class="table-scroll-wrapper"><table>');
    expect(r.html).toContain('alt="编译示例 · 配图 1"');
    expect(r.images).toEqual(["https://cdn.example/step.png?x=1"]);
    expect(r.html).toMatch(/<a href="https:\/\/cdn.example\/inline.jpg"/);
    for (const attr of ['loading="lazy"', 'decoding="async"', 'data-zoomable="true"', 'target="_blank"', 'rel="noopener noreferrer"']) expect(r.html).toContain(attr);
    expect(r.html).toContain('href="mailto:hi@example.org"');
    expect(r.html).toContain('href="/about"');
    expect(r.html).not.toMatch(/href="custom:|<template[\s>]|<class\s/i);
    expect(r.html).toMatch(/(?:&#x3C;|&lt;)template/i);
    expect(r.html).toMatch(/(?:&#x3C;|&lt;)class 'int'/i);
    expect(r.toc.map(t => [t.text, t.depth])).toEqual([["同名", 2], ["同名", 3], ["小标题", 4]]);
    expect(new Set(r.toc.map(t => t.id)).size).toBe(3);
    for (const entry of r.toc) {
      expect(r.html).toContain(`id="${entry.id}"`);
      expect(r.html).toContain(`href="#${entry.id}"`);
    }
    expect(r.html).toContain('data-lang="dockerfile"');
    expect(r.html).toContain('data-lang="text"');
    expect(r.html.match(/aria-label="复制代码"/g)).toHaveLength(2);
    expect(r.html).toContain("--shiki-dark:");
    expect(r.html).toContain("--shiki-light:");
    expect(r.reading.codeLines).toBe(2);
  });
  it("区分 CJK、英文词、代码行，摘要只采用可读段落", async () => {
    const r = await renderMarkdown("# 标题\n\n你好 Python works\n\n```js\nlet a = 1\nlet b = 2\n```", "测试");
    expect(r.reading).toEqual({ cjkChars: 4, latinWords: 2, codeLines: 2, totalWords: 6, minutes: 1, label: "约 1 分钟" });
    expect(r.plainExcerpt).toBe("你好 Python works");
  });
  it("逐篇核对源 AST 中的 GFM 表格与旧图片链接，允许今后新增文章", () => {
    const docs = repo.getPostSlugs().map(slug => repo.getPostBySlug(slug)!);
    const parser = unified().use(remarkParse).use(remarkGfm);
    for (const doc of docs) {
      const md = parser.parse(doc.rawMarkdown);
      let tables = 0, images = 0;
      visit(md, "table", () => { tables++; });
      visit(md, "paragraph", ({ children }) => {
        const link = children[0];
        if (children.length === 1 && link.type === "link" && !link.children.length && !link.title &&
          /\.(?:png|jpe?g|webp|gif|svg)(?:[?#].*)?$/i.test(link.url)) images++;
      });
      expect(doc.html.match(/<table>/g) ?? []).toHaveLength(tables);
      expect(doc.html.match(/alt="[^"]* · 配图 \d+"/g) ?? []).toHaveLength(images);
    }
    expect(docs.every(p => p.excerpt.length && /[^.…]/.test(p.excerpt) && Array.from(p.excerpt).length <= 160)).toBe(true);
  });
});

describe("发布清单、分类推导、缓存及目录边界", () => {
  it("首页置顶、时间归档、分类推导与相关推荐均正常工作，摘要遵守来源优先级", async () => {
    const root = fixture();
    const { manifest, details } = await compileContent(root, [
      { filename: "pinned.md", source: source("id: pinned\ntop: true\ntags: [番剧]\ndescription: 简介").replace("2024-02-29", "2023-12-31") },
      { filename: "b.md", source: source("id: b\ntags: [游戏]\nexcerpt: ...", "段落摘要") },
      { filename: "a.md", source: source("id: a\ntags: [二次元, 番剧]\nexcerpt: 摘要\ndescription: 简介") },
    ], "v");
    expect(manifest.posts.map(p => p.id)).toEqual(["pinned", "a", "b"]);
    expect(manifest.posts.map(p => p.category.slug)).toEqual(["acg", "acg", "games"]);
    expect(manifest.archives.flatMap(y => y.months.flatMap(m => m.posts.map(p => p.id)))).toEqual(["a", "b", "pinned"]);
    expect(details.b.neighbors).toMatchObject({ prev: { id: "pinned" }, next: { id: "a" } });
    expect(details.a.related[0]).toMatchObject({ id: "pinned", reason: "共同标签 · 番剧" });
    expect(manifest.posts.map(p => p.excerpt)).toEqual(["简介", "摘要", "段落摘要"]);
  });
  it("校验重复规范名、别名、ID、缺失的封面和正文图片", async () => {
    const root = fixture();
    for (const meta of ["slug: A", "aliases: [a]", "id: fixed"]) {
      await expect(compileContent(root, [
        { filename: "a.md", source: source("id: fixed") }, { filename: "b.md", source: source(meta) },
      ], "v")).rejects.toThrow(/重复/);
    }
    for (const input of [source("cover: /images/lost.png"), source("", "[](/images/lost.png)"), source("", "![图][p]\n\n[p]: /lost.png")]) {
      await expect(compileContent(root, [{ filename: "a.md", source: input }], "v")).rejects.toThrow(/本地图片缺失/);
    }
  });
  it("拒绝跳出 content/posts 的真实目录链接", () => {
    const root = fixture();
    fs.symlinkSync(path.join(root, "public"), path.join(root, "content/posts/linked"), process.platform === "win32" ? "junction" : "dir");
    expect(() => readSources(root)).toThrow(/超出目录/);
  });
  it("构建缓存、强制构建、只读校验和校验失败均通过真实文件验证", async () => {
    const root = fixture();
    for (const file of ["src/config/curation.ts", "package-lock.json", ...["compiler", "frontmatter", "corpus", "markdown", "search-index"].map(name => "src/lib/content/" + name + ".ts")]) {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      fs.copyFileSync(path.resolve(file), path.join(root, file));
    }
    const input = path.join(root, "content/posts/old.md"), output = path.join(root, "src/generated/content");
    fs.writeFileSync(input, source("slug: new\nexcerpt: 首选\ndescription: 次选\naliases: [更早]\ntop: true"));
    fs.writeFileSync(path.join(root, "content/posts/draft.md"), source("draft: true\ntags: [秘密]"));
    expect((await buildContent(root, { check: true })).count).toBe(1);
    expect(fs.existsSync(output)).toBe(false);
    const built = await buildContent(root);
    const stamps = () => fs.readdirSync(output).map(file => fs.statSync(path.join(output, file)).mtimeMs);
    const before = stamps();
    expect((await buildContent(root)).cached).toBe(true);
    await buildContent(root, { check: true });
    expect(stamps()).toEqual(before);
    const manifest = JSON.parse(fs.readFileSync(path.join(output, "manifest.json"), "utf8"));
    expect(manifest.aliasMap).toEqual({ old: "new", 更早: "new" });
    expect(manifest.posts[0]).toMatchObject({ slug: "new", top: true, excerpt: "首选" });
    expect(JSON.stringify(manifest)).not.toContain("秘密");
    expect((await buildContent(root, { force: true })).cached).toBe(false);
    fs.appendFileSync(path.join(root, "src/config/curation.ts"), "\n");
    expect((await buildContent(root)).contentVersion).not.toBe(built.contentVersion);
    const changed = stamps();
    fs.writeFileSync(input, source("", "![](/missing.png)"));
    await expect(buildContent(root, { check: true })).rejects.toThrow(/old.md.*本地图片缺失/);
    expect(stamps()).toEqual(changed);
  });
});

describe("站点配置、同步仓库与规范链接", () => {
  it("站点配置精简为 6 项二次元核心导航，不含早报与新闻财经书签", () => {
    expect(siteConfig.title).toBe("这个爱酱不太聪明");
    expect(siteConfig.tagline).toBe("二次元 · 番剧 · 游戏 · 技术折腾");
    expect(siteConfig.menu.map(item => item.url)).toEqual([
      "/", "/archives", "/tags", "/wallpaper", "/links", "/about",
    ]);
    const bookmarkJson = JSON.stringify(siteConfig.bookmarks);
    expect(bookmarkJson).not.toMatch(/reuters|caixin|ycombinator|快报|早报/i);
    expect(siteConfig.bookmarks.length).toBeGreaterThanOrEqual(3);
  });
  it("链接只在 href 层编码一次，畸形编码保留原值", () => {
    const raw = "半价 50%";
    expect(getPostHref(raw)).toBe("/posts/" + encodeURIComponent(raw));
    expect(getTagHref(raw)).toBe("/tags/" + encodeURIComponent(raw));
    expect(getPageHref(1)).toBe("/");
    expect(getPageHref(2)).toBe("/page/2");
    expect(getPageHref(1, raw)).toBe(getCategoryHref(raw));
    expect(getPageHref(2, raw)).toBe("/?category=" + encodeURIComponent(raw) + "&page=2");
    expect(getAbsoluteUrl(getPostHref(raw))).toBe(siteConfig.url + getPostHref(raw));
    expect(safeDecodeParam("bad%")).toBe("bad%");
    expect(safeDecodeParam(encodeURIComponent(raw))).toBe(raw);
  });
  it.each([
    ["激活", "activation", false],
    ["activation", "activation", true],
    [encodeURIComponent("激活"), "activation", false],
  ] as const)("解析标签 %s", (param, slug, canonical) => {
    expect(repo.resolveTagParam(param)).toMatchObject({ isCanonical: canonical, tag: { slug } });
    expect(repo.getPostsByTagSlug(slug).length).toBe(repo.resolveTagParam(param)?.tag.count);
  });
  it("仅上线正式保留文章，四大规范分类完整且不残留早报示例模板", () => {
    const posts = repo.getAllPostsMeta(), time = repo.getPostsByChronology(), slugs = repo.getPostSlugs();
    const publishedSources = readSources(process.cwd()).filter(s => !parseFrontmatter(s.source, path.basename(s.filename, ".md")).data.draft);
    expect(posts).toHaveLength(publishedSources.length);
    expect(new Set(slugs).size).toBe(posts.length);
    expect(slugs).toContain("Win11激活");
    expect(slugs).not.toContain("2026-12-25-每日快报-示例模板");
    expect(slugs.every(slug => !/%[0-9A-F]{2}/i.test(slug))).toBe(true);
    expect(posts.map(p => p.id)).toEqual([...time].sort((a,b) => Number(b.top) - Number(a.top)).map(p => p.id));
    expect(time).toEqual([...time].sort((a,b) => b.dateTimestamp - a.dateTimestamp || (a.id < b.id ? -1 : 1)));
    expect(repo.getRecentPosts(6)).toEqual(time.slice(0, 6));
    expect(repo.getContentStats().totalPosts).toBe(posts.length);
    expect(repo.getContentStats().totalCategories).toBe(4);
    expect(repo.getFeaturedPosts().every(p => p.featured)).toBe(true);
    const tags = repo.getAllTags();
    expect(tags).toEqual([...tags].sort((a,b) => b.count - a.count || (a.slug < b.slug ? -1 : 1)));
    expect(new Set(repo.getTagStaticParams().map(s => s.toLowerCase())).size).toBe(tags.length);
    const categories = repo.getAllCategories();
    expect(categories.map(c => c.slug)).toEqual(["tech", "games", "acg", "daily-life"]);
    for (const category of categories) {
      const page = repo.getPaginatedPosts({ category: category.slug, page: 200, pageSize: 2 });
      expect(page).toMatchObject({ total: category.count, category, currentPage: Math.max(1, page.totalPages) });
      expect(page.posts.every(p => p.category.slug === category.slug)).toBe(true);
      expect(repo.getCategoryBySlug(category.slug)).toEqual(category);
    }
    const win11 = repo.getPostBySlug("Win11激活")!;
    expect(win11).not.toBeNull();
    expect(win11.category.slug).toBe("tech");
    expect(repo.isPublishedPostId(win11.id)).toBe(true);
    for (const unknown of ["../README", "__proto__", "constructor", "TimescaleDB智能降采样实现", "2026-12-25-每日快报-示例模板"]) {
      expect(repo.getPostBySlug(unknown)).toBeNull();
      expect(repo.resolvePostAlias(unknown)).toBeNull();
      expect(repo.isPublishedPostId(unknown)).toBe(false);
    }
  });
});
