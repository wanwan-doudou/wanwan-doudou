import type { Metadata } from "next";
import Link from "next/link";
import { Calendar } from "lucide-react";
import {
  getAllCategories,
  getArchives,
  getContentStats,
} from "@/lib/content/repository";
import { getPostHref } from "@/lib/content/urls";
import { PageAnimeBanner } from "@/components/anime/PageAnimeBanner";
import { cn } from "@/lib/utils";

interface ArchivesPageProps {
  searchParams: Promise<{
    category?: string | string[];
  }>;
}

export const metadata: Metadata = {
  title: "时光归档",
  description: "按年份与月份编排的全部次元手记卷宗与分类目录。",
  alternates: { canonical: "/archives" },
};

const MIN_POSTS_FOR_STATS = 10;

function formatArchiveDay(dateStr: string): string {
  const parsed = Number.parseInt(dateStr.slice(8, 10), 10);
  return Number.isNaN(parsed) ? dateStr.slice(8, 10) : String(parsed);
}

export default async function ArchivesPage({
  searchParams,
}: ArchivesPageProps) {
  const params = await searchParams;
  const rawCategory = Array.isArray(params.category)
    ? params.category[0]
    : params.category;
  const activeCategorySlug = rawCategory?.trim() || undefined;

  const categories = getAllCategories();
  const nonEmptyCategories = categories.filter((cat) => cat.count > 0);
  const visibleCategories = activeCategorySlug
    ? categories.filter(
        (cat) => cat.count > 0 || cat.slug === activeCategorySlug
      )
    : nonEmptyCategories;
  const showCategoryNav =
    nonEmptyCategories.length >= 2 || Boolean(activeCategorySlug);

  const stats = getContentStats();
  const archives = getArchives(activeCategorySlug);
  const showStatsMeta = stats.totalPosts >= MIN_POSTS_FOR_STATS;

  return (
    <div>
      <PageAnimeBanner
        title="时光归档"
        verticalLabel="光影年表 · 卷宗目录"
        meta={
          showStatsMeta ? (
            <span className="font-mono tabular-nums">
              {stats.yearsSpan ? `${stats.yearsSpan} · ` : ""}共{" "}
              {stats.totalPosts} 篇 · 约{" "}
              {stats.totalWords.toLocaleString("zh-CN")} 字
            </span>
          ) : undefined
        }
      />

      <div className="relative z-10">
        <div className="mx-auto min-h-[54vh] max-w-6xl space-y-6 px-6 pb-20 pt-1 sm:px-8 sm:pb-28">
          {/* 轻透分类切换（仅在有效分类 ≥ 2 个或处于分类筛选态时显示） */}
          {showCategoryNav && (
            <nav
              aria-label="按分类筛选归档"
              className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-white/15 pb-0 pt-1 text-sm"
            >
              <Link
                href="/archives"
                aria-current={!activeCategorySlug ? "page" : undefined}
                className={cn(
                  "relative pb-3 tracking-[0.06em] transition-colors tabular-nums [text-shadow:0_1px_10px_rgba(0,0,0,0.75)]",
                  !activeCategorySlug
                    ? "font-semibold text-white"
                    : "text-white/75 hover:text-white"
                )}
              >
                <span>全部</span>
                <span className="ml-1.5 font-mono text-xs text-white/65">
                  {stats.totalPosts}
                </span>
                {!activeCategorySlug && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[1.5px] bg-pink-400"
                  />
                )}
              </Link>

              {visibleCategories.map((cat) => {
                const isSelected = activeCategorySlug === cat.slug;
                return (
                  <Link
                    key={cat.slug}
                    href={`/archives?category=${encodeURIComponent(cat.slug)}`}
                    aria-current={isSelected ? "page" : undefined}
                    className={cn(
                      "relative pb-3 tracking-[0.06em] transition-colors tabular-nums [text-shadow:0_1px_10px_rgba(0,0,0,0.75)]",
                      isSelected
                        ? "font-semibold text-white"
                        : "text-white/75 hover:text-white"
                    )}
                  >
                    <span>{cat.name}</span>
                    <span className="ml-1.5 font-mono text-xs text-white/65">
                      {cat.count}
                    </span>
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[1.5px] bg-pink-400"
                      />
                    )}
                  </Link>
                );
              })}
            </nav>
          )}

          {/* 原版零模糊全透明细框年/月时间轴：原画 100% 锐利直出，绝不糊脸、绝无白块 */}
          <div className="rounded-2xl border border-white/14 bg-gradient-to-b from-black/[0.14] via-black/[0.08] to-transparent px-6 py-7 sm:px-8 sm:py-8">
            {archives.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-medium text-white [text-shadow:0_1px_10px_rgba(0,0,0,0.75)]">
                  当前分类下暂无归档文章
                </p>
                <Link
                  href="/archives"
                  className="mt-4 inline-block text-xs font-medium text-pink-300 transition-colors hover:text-white hover:underline [text-shadow:0_1px_8px_rgba(0,0,0,0.7)]"
                >
                  查看全部归档 →
                </Link>
              </div>
            ) : (
              <div className="space-y-8">
                {archives.map((yearGroup) => (
                  <section
                    key={yearGroup.year}
                    id={`year-${yearGroup.year}`}
                    className="scroll-mt-24"
                  >
                    <h2 className="mb-4 flex items-center gap-2 text-xl font-bold tracking-[0.04em] text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.8),0_1px_3px_rgba(0,0,0,0.85)] tabular-nums">
                      <Calendar
                        className="h-5 w-5 text-pink-400 drop-shadow-[0_1px_6px_rgba(0,0,0,0.6)]"
                        aria-hidden="true"
                      />
                      <span>{yearGroup.year}年</span>
                    </h2>

                    <div className="space-y-4">
                      {yearGroup.months.map((monthGroup) => (
                        <div
                          key={`${yearGroup.year}-${monthGroup.month}`}
                          className="pl-3 sm:pl-4"
                        >
                          <h3 className="mb-2 text-base font-semibold tracking-[0.06em] text-white [text-shadow:0_1px_10px_rgba(0,0,0,0.8),0_1px_3px_rgba(0,0,0,0.85)] tabular-nums sm:text-lg">
                            {monthGroup.month}月
                          </h3>

                          <ul className="space-y-1.5 border-l border-white/25 pl-4">
                            {monthGroup.posts.map((post) => (
                              <li key={post.id} className="relative">
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute -left-[20.5px] top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.85)]"
                                />

                                <Link
                                  href={getPostHref(post.slug)}
                                  className="group inline-flex max-w-full items-baseline gap-2.5 rounded-lg px-2 py-1 text-white [text-shadow:0_1px_12px_rgba(0,0,0,0.82),0_1px_3px_rgba(0,0,0,0.9)] transition-colors duration-200 hover:bg-black/20 hover:text-cyan-300"
                                >
                                  <time
                                    dateTime={post.date}
                                    className="shrink-0 font-mono text-sm text-white/90 tabular-nums transition-colors duration-200 group-hover:text-cyan-300"
                                  >
                                    {formatArchiveDay(post.date)}日
                                  </time>
                                  <span className="min-w-0 text-[15px] leading-relaxed tracking-[0.02em] sm:text-base">
                                    {post.title}
                                  </span>
                                  <span
                                    aria-hidden="true"
                                    className="shrink-0 text-[11px] text-pink-300 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                                  >
                                    ✦
                                  </span>
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
