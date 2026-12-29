import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  CATEGORY_DEFINITIONS, EXPLICIT_POST_LINKS, FEATURED_POST_SLUGS, TAG_NORMALIZATION_MAP,
} from "@/config/curation";
import { byChronology, compareSlug, groupArchives, type ContentManifest, type SectionText } from "./corpus";
import { parseFrontmatter } from "./frontmatter";
import { excerptFrom, renderMarkdown } from "./markdown";
import { buildSearchIndex } from "./search-index";
import type {
  CategoryWithCount, PostDetail, PostNavRef, PostSummary, RelatedPostRef, TagWithCount, TaxonomyTerm,
} from "./types";

// c39f52c 将这些已发布短文合并为四篇，旧书签仍应落到相应的新文章。
const mergedSlugs: Record<string, string[]> = {
  "Element-UI常用组件实践-Carousel-Pagination-Dropdown": [
    "element-Carousel走马灯", "element-Pagination-分页", "element-ui中的el-dropdown下拉框防止点一下就隐藏的问题",
  ],
  "Java爬虫实战-JSoup抓取与403处理": ["Java-爬虫", "Java爬虫之JSoup使用教程", "java爬虫-403_使用java爬虫获取网络资源403错误解决"],
  "Vue组件通信与渲染时机踩坑汇总": ["Vue子组件给父组件传值", "vmnextTick-callback", "vue-props父组件向子组件传值", "vue-数据绑定注意事项", "vue使用踩坑"],
  "uni-app页面通信与数据缓存实践": ["uni-app-监听和触发全局自定义事件", "uni-app数据缓存", "uniapp-navigateTo跳转", "uniapp键盘弹出页面内容被顶上去解决办法", "使用uninavigateTo传递对象"],
};

const categoryHints: Record<string, string[]> = {
  tech: ["activation", "windows", "tools", "tech", "ai"],
  games: ["games"],
  acg: ["acg", "anime", "wallpaper"],
  "daily-life": ["daily-life"],
};
const categoryNames = new Map(CATEGORY_DEFINITIONS.flatMap(c => [c.slug, c.name, ...c.aliases].map(key => [key.toLowerCase(), c] as const)));
const knownTags = new Map(Object.entries(TAG_NORMALIZATION_MAP));
for (const tag of knownTags.values()) {
  knownTags.set(tag.slug, tag);
  knownTags.set(tag.name.toLowerCase(), tag);
}

function tagFor(raw: string): TaxonomyTerm {
  const key = raw.normalize("NFC").toLowerCase();
  const slug = /[/\\%?#]/.test(key) || key === "." || key === ".." ? "tag-" + createHash("sha256").update(key).digest("hex").slice(0, 16) : key.replace(/\s+/g, "-");
  return knownTags.get(key) ?? { slug, name: raw };
}

function categoryFor(explicit: string | undefined, tags: TaxonomyTerm[]): TaxonomyTerm {
  const hint = Object.entries(categoryHints).find(([, keys]) => tags.some(tag => keys.includes(tag.slug)))?.[0];
  const category = categoryNames.get(explicit?.toLowerCase() || hint || "tech");
  if (!category) throw new Error(`未知分类 ${explicit}`);
  const { slug, name, description } = category;
  return { slug, name, description };
}

function assertWithin(root: string, target: string) {
  const relative = path.relative(root, target);
  if (relative === ".." || relative.startsWith(".." + path.sep) || path.isAbsolute(relative)) {
    throw new Error(`路径超出目录 ${root}: ${target}`);
  }
}

export function readSources(root: string) {
  const postsRoot = path.join(fs.realpathSync(root), "content", "posts");
  assertWithin(postsRoot, fs.realpathSync(postsRoot));
  const sources: { filename: string; source: string }[] = [];
  const visited = new Set<string>();
  function walk(directory: string) {
    const real = fs.realpathSync(directory);
    assertWithin(postsRoot, real);
    if (visited.has(real)) throw new Error(`目录重复或循环链接 ${directory}`);
    visited.add(real);
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isDirectory() && !entry.isSymbolicLink() && !/\.md$/i.test(entry.name)) continue;
      const file = path.join(directory, entry.name);
      const resolved = fs.realpathSync(file);
      assertWithin(postsRoot, resolved);
      const stat = fs.statSync(resolved);
      if (stat.isDirectory()) walk(file);
      else if (/\.md$/i.test(entry.name)) {
        if (!stat.isFile()) throw new Error(`无效文章文件 ${file}`);
        sources.push({ filename: path.relative(postsRoot, file).split(path.sep).join("/"), source: fs.readFileSync(resolved, "utf8") });
      }
    }
  }
  walk(postsRoot);
  return sources.sort((a, b) => compareSlug(a.filename, b.filename));
}

function checkImage(root: string, src: string) {
  if (/^https?:\/\//i.test(src)) return;
  if (/^(?:[a-z][\w+.-]*:|\/\/|\\)/i.test(src)) throw new Error(`不支持的图片地址 ${src}`);
  const relative = decodeURIComponent(src.split(/[?#]/, 1)[0]).replace(/^\/+/, "");
  const publicRoot = path.join(fs.realpathSync(root), "public");
  const file = path.resolve(publicRoot, relative);
  assertWithin(publicRoot, file);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Error(`本地图片缺失 ${src}`);
  assertWithin(publicRoot, fs.realpathSync(file));
}

function nav(post?: PostSummary): PostNavRef | null {
  if (!post) return null;
  const { id, slug, title, date, category, reading } = post;
  return { id, slug, title, date, category, readingMinutes: reading.minutes };
}

function relatedPosts(post: PostSummary, others: PostSummary[]): RelatedPostRef[] {
  const tags = new Set(post.tags.map(tag => tag.slug));
  return others.flatMap(other => {
    if (other.id === post.id) return [];
    const edge = EXPLICIT_POST_LINKS.find(({ a, b }) =>
      (a === post.slug && b === other.slug) || (b === post.slug && a === other.slug));
    const shared = other.tags.filter(tag => tags.has(tag.slug));
    const score = (edge ? 100 : 0) + shared.length * 3 + Number(post.category.slug === other.category.slug);
    if (!score) return [];
    const reason = edge?.reason || (shared.length ?
      "共同标签 · " + shared.map(tag => tag.name).join("、") : "同一分类 · " + post.category.name);
    return [{ ...nav(other)!, excerpt: other.excerpt, reason, score }];
  }).sort((a, b) => b.score - a.score || compareSlug(b.date, a.date) || compareSlug(a.id, b.id)).slice(0, 4);
}

export async function compileContent(root: string, sources: ReturnType<typeof readSources>, contentVersion: string) {
  const posts: PostSummary[] = [];
  const details: Record<string, PostDetail> = Object.create(null);
  const sections: Record<string, SectionText[]> = Object.create(null);
  const aliasMap: Record<string, string> = Object.create(null);
  const claimed = new Map<string, string>(), ids = new Set<string>();
  const tagMap = new Map<string, TagWithCount>();
  const categories: CategoryWithCount[] = CATEGORY_DEFINITIONS.map(({ slug, name, description }) => ({ slug, name, description, count: 0 }));

  for (const { filename, source } of sources) {
    try {
      const stem = path.basename(filename, path.extname(filename)).normalize("NFC");
      const { data, markdown } = parseFrontmatter(source, stem);
      const slug = data.slug.normalize("NFC");
      const id = data.id ?? "p-" + createHash("sha256").update(stem).digest("hex").slice(0, 20);
      if (ids.has(id)) throw new Error(`重复文章 ID ${id}`);
      ids.add(id);
      const history = Object.hasOwn(mergedSlugs, stem) ? mergedSlugs[stem] : [];
      const aliases = [...new Set([...data.aliases, stem, ...history])].filter(alias => alias !== slug);
      for (const key of [slug, ...aliases]) {
        const folded = key.normalize("NFC").toLowerCase();
        if (claimed.has(folded) && claimed.get(folded) !== id) throw new Error(`重复 slug 或别名 ${key}`);
        claimed.set(folded, id);
      }
      const rendered = await renderMarkdown(markdown, data.title);
      const cover = data.cover ?? data.preview;
      for (const image of [...rendered.images, ...(cover ? [cover] : [])]) checkImage(root, image);
      const tags = [...new Map(data.tags.map(raw => { const tag = tagFor(raw); return [tag.slug, tag]; })).values()];
      const category = categoryFor(data.category ?? data.categories[0], tags);
      if (data.draft) continue;
      for (const alias of aliases) aliasMap[alias] = slug;
      for (const tag of tags) {
        const term = tagMap.get(tag.slug) ?? { ...tag, count: 0, aliases: [] };
        term.count++;
        term.aliases = [...new Set([...term.aliases, tag.name, ...data.tags.filter(raw => tagFor(raw).slug === tag.slug)])];
        tagMap.set(tag.slug, term);
      }
      categories.find(c => c.slug === category.slug)!.count++;
      const post: PostSummary = {
        id, slug, aliases, title: data.title, date: data.date, updatedAt: data.updatedAt,
        dateTimestamp: Date.parse(data.date + "T00:00:00Z"),
        excerpt: excerptFrom(data.excerpt, data.description, rendered.plainExcerpt, data.title),
        category, tags, cover,
        featured: data.featured || FEATURED_POST_SLUGS.has(slug),
        top: data.top, draft: false, reading: rendered.reading, hasImages: rendered.images.length > 0,
        hasTables: rendered.hasTables, codeBlockCount: rendered.codeBlockCount,
      };
      posts.push(post);
      details[id] = { ...post, html: rendered.html, rawMarkdown: markdown, toc: rendered.toc, related: [], neighbors: { prev: null, next: null } };
      sections[id] = rendered.sections;
    } catch (cause) {
      throw new Error(`${filename}: ${cause instanceof Error ? cause.message : cause}`, { cause });
    }
  }

  for (const [alias, definition] of knownTags) {
    const term = tagMap.get(definition.slug);
    if (term && !term.aliases.includes(alias)) term.aliases.push(alias);
  }
  const tags = [...tagMap.values()].sort((a, b) => b.count - a.count || compareSlug(a.slug, b.slug));
  const chronological = [...posts].sort(byChronology);
  chronological.forEach((post, i) => {
    details[post.id].neighbors = { prev: nav(chronological[i + 1]), next: nav(chronological[i - 1]) };
    details[post.id].related = relatedPosts(post, chronological);
  });
  posts.sort((a, b) => Number(b.top) - Number(a.top) || byChronology(a, b));
  const archives = groupArchives(chronological);
  const years = archives.map(group => group.year);
  const manifest: ContentManifest = {
    contentVersion, posts, tags, categories, archives, aliasMap,
    stats: { contentVersion, builtAt: new Date().toISOString(), totalPosts: posts.length,
      totalWords: posts.reduce((sum, p) => sum + p.reading.totalWords, 0),
      totalCodeBlocks: posts.reduce((sum, p) => sum + p.codeBlockCount, 0),
      totalTags: tags.length, totalCategories: categories.length,
      yearsSpan: [...new Set([years.at(-1), years[0]])].filter(Boolean).join("–"),
      yearlyCounts: archives.map(({ year, count }) => ({ year, count })),
    },
  };
  return { manifest, details, sections, index: buildSearchIndex(posts, sections) };
}

const artifacts = ["posts-data.json", "sections.json", "search-index.json", "manifest.json"] as const;

export async function buildContent(root: string, options: { check?: boolean; force?: boolean } = {}) {
  const sources = readSources(root);
  const hash = createHash("sha256");
  // 编译规则与依赖更新也要使旧索引失效。
  for (const file of ["src/config/curation.ts", "package-lock.json", ...["compiler", "frontmatter", "corpus", "markdown", "search-index"].map(name => `src/lib/content/${name}.ts`)]) {
    hash.update(fs.readFileSync(path.join(root, file))).update("\0");
  }
  for (const { filename, source } of sources) hash.update(filename).update("\0").update(source).update("\0");
  const contentVersion = hash.digest("hex");
  const dir = path.join(root, "src/generated/content");
  if (!options.check && !options.force && artifacts.every(file => fs.existsSync(path.join(dir, file)))) {
    let cached: ContentManifest | undefined;
    try {
      cached = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
    if (cached?.contentVersion === contentVersion) return { count: cached.stats.totalPosts, cached: true, contentVersion };
  }
  const { manifest, details, sections, index } = await compileContent(root, sources, contentVersion);
  if (!options.check) {
    fs.mkdirSync(dir, { recursive: true });
    const data = [details, sections, index, manifest];
    const staging = artifacts.map(file => path.join(dir, file + "." + randomUUID() + ".tmp"));
    try {
      staging.forEach((file, i) => fs.writeFileSync(file, JSON.stringify(data[i]) + "\n", "utf8"));
      // 清单最后提交。中途失败时下次构建会按旧版本重新生成整组产物。
      staging.forEach((file, i) => fs.renameSync(file, path.join(dir, artifacts[i])));
    } finally {
      for (const file of staging) fs.rmSync(file, { force: true });
    }
  }
  return { count: manifest.posts.length, cached: false, contentVersion };
}
