import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";
import { getAllCategories, getAllTags } from "@/lib/content/repository";
import { searchContent } from "@/lib/content/search";
import { getPostHref, getTagHref } from "@/lib/content/urls";
import { PageAnimeBanner } from "@/components/anime/PageAnimeBanner";
import { HighlightedText } from "@/components/search/HighlightedText";
import { Pagination } from "@/components/posts/Pagination";

interface SearchPageProps {
  searchParams: Promise<{
    q?: string | string[];
    category?: string | string[];
    tag?: string | string[];
    page?: string | string[];
  }>;
}

const FIELD_LABEL = {
  title: "标题命中",
  tags: "标签命中",
  category: "分类命中",
  excerpt: "摘要命中",
  heading: "小节命中",
  body: "正文命中",
} as const;

export const metadata: Metadata = {
  title: "站内检索",
  description: "在全部手记、代码片段与话题标签中快速定位。",
  robots: { index: false, follow: true },
};

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const params = await searchParams;
  const categories = getAllCategories();
  const hotTags = getAllTags().slice(0, 8);
  const result = searchContent({
    query: params.q,
    category: params.category,
    tag: params.tag,
    page: params.page,
    pageSize: 12,
  });
  const visibleCategories = categories.filter(
    (cat) => cat.count > 0 || cat.slug === result.category
  );

  const hasFilter = Boolean(result.query || result.category || result.tag);

  const buildBasePath = () => {
    const qs = new URLSearchParams();
    if (result.query) qs.set("q", result.query);
    if (result.category) qs.set("category", result.category);
    if (result.tag) qs.set("tag", result.tag);
    const str = qs.toString();
    return str ? `/search?${str}` : "/search";
  };

  return (
    <div>
      <PageAnimeBanner
        title="站内检索"
        subtitle="在全部手记、代码片段与话题标签中快速定位"
        verticalLabel="次元检索 · 关键词探索"
      />

      <div className="relative z-10">
        <div className="mx-auto max-w-4xl space-y-6 px-6 pb-16 pt-2 sm:px-8 sm:pb-24">
          {/* 极简下划线/发丝线检索栏（原生 GET 提交） */}
          <section
            aria-label="站内检索表单"
            className="editorial-surface space-y-5 rounded-2xl p-6 sm:p-7"
          >
            <form
              action="/search"
              method="GET"
              className="flex flex-col gap-4 sm:flex-row sm:items-end"
            >
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  name="q"
                  defaultValue={result.query}
                  placeholder="输入关键词，在文章与笔记中检索..."
                  aria-label="搜索关键词"
                  className="h-11 w-full border-b border-border-strong bg-transparent pl-7 pr-2 text-sm text-foreground placeholder:text-ink-muted transition-colors focus:border-accent focus:outline-none"
                />
              </div>

              {visibleCategories.length > 0 && (
                <select
                  name="category"
                  defaultValue={result.category || ""}
                  aria-label="按分类限定范围"
                  className="h-11 border-b border-border-strong bg-transparent px-1 text-sm text-foreground transition-colors focus:border-accent focus:outline-none"
                >
                  <option value="" className="bg-surface text-foreground">
                    全部分类
                  </option>
                  {visibleCategories.map((cat) => (
                    <option
                      key={cat.slug}
                      value={cat.slug}
                      className="bg-surface text-foreground"
                    >
                      {cat.name} ({cat.count})
                    </option>
                  ))}
                </select>
              )}

              <button
                type="submit"
                className="h-10 shrink-0 rounded-lg border border-accent bg-accent px-6 text-xs font-medium tracking-[0.14em] text-accent-foreground transition-opacity hover:opacity-90"
              >
                检索
              </button>
            </form>

            {hotTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-muted">
                <span className="text-[11px] tracking-[0.12em]">热门标签</span>
                {hotTags.map((tag) => (
                  <Link
                    key={tag.slug}
                    href={`/search?tag=${encodeURIComponent(tag.slug)}`}
                    className="transition-colors hover:text-accent"
                  >
                    #{tag.name}
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* 结果状态与命中面板 */}
          <div className="anime-reading-surface rounded-2xl p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 text-xs text-ink-muted tabular-nums">
              <div className="flex flex-wrap items-center gap-2">
                {hasFilter ? (
                  <>
                    <span>
                      找到{" "}
                      <strong className="font-mono font-semibold text-foreground">
                        {result.total}
                      </strong>{" "}
                      篇匹配文章
                    </span>
                    {result.query && <span>· 关键词「{result.query}」</span>}
                    {result.tag && <span>· 标签 #{result.tag}</span>}
                  </>
                ) : (
                  <span>
                    输入关键词后按回车，即可高亮定位匹配的正文片段与小节。
                  </span>
                )}
              </div>

              {hasFilter && (
                <Link
                  href="/search"
                  className="text-xs font-medium text-accent hover:underline"
                >
                  清空筛选
                </Link>
              )}
            </div>

            {/* 空闲状态 / 无结果 / 检索结果 */}
            {!hasFilter ? (
              <div className="mt-8 flex flex-wrap items-center gap-6 text-xs text-ink-secondary">
                <Link
                  href="/archives"
                  className="transition-colors hover:text-accent"
                >
                  浏览时光归档 →
                </Link>
                <Link
                  href="/tags"
                  className="transition-colors hover:text-accent"
                >
                  查看标签索引 →
                </Link>
                <Link
                  href="/wallpaper"
                  className="transition-colors hover:text-accent"
                >
                  前往壁纸画廊 →
                </Link>
              </div>
            ) : result.hits.length === 0 ? (
              <div className="px-4 py-12 text-center">
                <p className="text-sm font-medium text-foreground">
                  未找到匹配的内容
                </p>
                <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-ink-muted">
                  可以尝试缩减关键词、切换为「全部分类」重新检索，或前往时光归档与标签索引慢慢翻阅。
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-xs">
                  <Link
                    href="/search"
                    className="rounded-lg border border-border-strong px-4 py-2 font-medium text-foreground transition-colors hover:border-accent hover:text-accent"
                  >
                    重置条件
                  </Link>
                  <Link
                    href="/archives"
                    className="text-ink-secondary transition-colors hover:text-accent"
                  >
                    时光归档 →
                  </Link>
                  <Link
                    href="/tags"
                    className="text-ink-secondary transition-colors hover:text-accent"
                  >
                    标签索引 →
                  </Link>
                </div>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-border">
                {result.hits.map((hit) => {
                  const href = hit.headingId
                    ? `${getPostHref(hit.slug)}#${encodeURIComponent(hit.headingId)}`
                    : getPostHref(hit.slug);
                  return (
                    <article
                      key={`${hit.postId}-${hit.headingId || "root"}`}
                      className="group py-6 first:pt-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted tabular-nums">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono">{hit.date}</span>
                          <span aria-hidden="true">·</span>
                          <span>{hit.category.name}</span>
                        </div>
                        <span className="font-mono text-[11px] text-accent">
                          {FIELD_LABEL[hit.matchedField]}
                        </span>
                      </div>

                      <h2 className="mt-2.5 text-lg font-semibold tracking-tight text-foreground">
                        <Link
                          href={href}
                          className="inline-flex items-center gap-1.5 transition-colors hover:text-accent"
                        >
                          <span>{hit.title}</span>
                          <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-muted/70 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" />
                        </Link>
                      </h2>

                      {hit.headingText && (
                        <Link
                          href={href}
                          className="mt-1 inline-block text-xs text-accent hover:underline"
                        >
                          # {hit.headingText}
                        </Link>
                      )}

                      <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
                        <HighlightedText
                          text={hit.snippet}
                          ranges={hit.highlights}
                        />
                      </p>

                      {hit.tags.length > 0 && (
                        <div className="mt-3.5 flex flex-wrap gap-3 text-xs text-ink-muted">
                          {hit.tags.slice(0, 4).map((tag) => (
                            <Link
                              key={tag.slug}
                              href={getTagHref(tag.slug)}
                              className="transition-colors hover:text-accent"
                            >
                              #{tag.name}
                            </Link>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}

                <div className="pt-8">
                  <Pagination
                    currentPage={result.page}
                    totalPages={result.totalPages}
                    basePath={buildBasePath()}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
